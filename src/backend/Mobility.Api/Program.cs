using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Mobility.Application.Bikes;
using Mobility.Infrastructure.Ingestion;
using Mobility.Infrastructure.Persistence;
using Mobility.Infrastructure.Providers;

var collectOnce = args.Contains("--collect-once", StringComparer.Ordinal);
var migrateOnly = args.Contains("--migrate-only", StringComparer.Ordinal);
if (collectOnce && migrateOnly) throw new ArgumentException("Choose only one command.");
var builder = WebApplication.CreateBuilder(args.Where(x => x is not "--collect-once" and not "--migrate-only").ToArray());
builder.Services.AddProblemDetails();
builder.Services.AddOpenApi();
builder.Services.ConfigureHttpJsonOptions(o => { o.SerializerOptions.Converters.Add(new JsonStringEnumConverter()); o.SerializerOptions.NumberHandling = JsonNumberHandling.Strict; });
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddOptions<GbfsOptions>().BindConfiguration("Gbfs")
    .Validate(o => Uri.TryCreate(o.BaseUrl, UriKind.Absolute, out var uri) &&
        (uri.Scheme == Uri.UriSchemeHttps || (builder.Environment.IsDevelopment() && uri.IsLoopback)) &&
        o.PollIntervalSeconds is >= 15 and <= 3600, "GBFS configuration is invalid.").ValidateOnStart();

var connection = builder.Configuration.GetConnectionString("Mobility") ??
    throw new InvalidOperationException("Configure ConnectionStrings:Mobility.");
if (connection.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase) ||
    connection.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase))
    connection = PostgresConnection.FromUrl(connection);
builder.Services.AddDbContext<MobilityDbContext>(options => options.UseNpgsql(connection,
    postgres => postgres.UseNetTopologySuite()));
builder.Services.AddScoped<IBikeStore, PostgresBikeStore>();
var freshnessMinutes = builder.Configuration.GetValue("BikeRead:FreshnessMinutes", BikeService.DefaultFreshnessMinutes);
if (freshnessMinutes is < 1 or > 120)
    throw new InvalidOperationException("BikeRead:FreshnessMinutes must be between 1 and 120.");
builder.Services.AddScoped(services => new BikeService(
    services.GetRequiredService<IBikeStore>(), services.GetRequiredService<TimeProvider>(), freshnessMinutes));
builder.Services.AddHttpClient<IBikeFeedProvider, GbfsClient>((services, http) =>
{
    var options = services.GetRequiredService<Microsoft.Extensions.Options.IOptions<GbfsOptions>>().Value;
    http.BaseAddress = new Uri(options.BaseUrl.TrimEnd('/') + "/");
    http.Timeout = TimeSpan.FromSeconds(20);
    http.DefaultRequestHeaders.UserAgent.ParseAdd("SalvadorMobilityHub/0.1 (+https://github.com/IgorGarciaCosta/SalvadorMobilityHub)");
});
var trafficDailyLimit = builder.Configuration.GetValue("TomTom:DailyTileLimit", 2500);
if (trafficDailyLimit is < 1 or > 5000)
    throw new InvalidOperationException("TomTom:DailyTileLimit must be between 1 and 5000.");
builder.Services.AddSingleton(services => new TrafficTileBudget(
    services.GetRequiredService<TimeProvider>(), trafficDailyLimit));
builder.Services.AddHttpClient<TomTomTrafficClient>(http =>
{
    http.BaseAddress = new Uri("https://api.tomtom.com/");
    http.Timeout = TimeSpan.FromSeconds(12);
    http.MaxResponseContentBufferSize = TomTomTrafficClient.MaxImageBytes;
}).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler
{
    AllowAutoRedirect = false,
    MaxConnectionsPerServer = 8
}).RedactLoggedHeaders(new[] { "TomTom-Api-Key" });

builder.Services.AddSingleton<BikeIngestionService>();
if (!collectOnce && !migrateOnly && builder.Configuration.GetValue("Gbfs:BackgroundEnabled", true))
    builder.Services.AddHostedService<BikeIngestionWorker>();
var origins = (builder.Configuration["Cors:AllowedOrigins"] ?? "")
    .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
builder.Services.AddCors(options => options.AddDefaultPolicy(policy =>
    policy.WithOrigins(origins).WithMethods("GET").AllowAnyHeader()));
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("read-api", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 120, Window = TimeSpan.FromMinutes(1) }));
    options.AddPolicy("traffic-tiles", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 90, Window = TimeSpan.FromMinutes(1) }));
});
builder.Services.AddOutputCache(options =>
    options.AddPolicy("bike-read", policy => policy.Expire(TimeSpan.FromSeconds(10))));

var app = builder.Build();
if (migrateOnly)
{
    // Schema changes are an explicit release operation, never a side effect of startup.
    await using var scope = app.Services.CreateAsyncScope();
    await scope.ServiceProvider.GetRequiredService<MobilityDbContext>().Database.MigrateAsync();
    return;
}

if (collectOnce)
{
    var result = await app.Services.GetRequiredService<BikeIngestionService>().CollectAsync(true, default);
    if (!result.Succeeded) Environment.ExitCode = 1;
    else if (app.Configuration.GetValue<int>("Database:SnapshotRetentionDays") is >= 30 and <= 365)
    {
        await using var scope = app.Services.CreateAsyncScope();
        var days = app.Configuration.GetValue<int>("Database:SnapshotRetentionDays");
        var cutoff = DateTimeOffset.UtcNow.AddDays(-days);
        await scope.ServiceProvider.GetRequiredService<MobilityDbContext>().Snapshots
            .Where(s => s.ReportedAt < cutoff).ExecuteDeleteAsync();
    }
    await app.DisposeAsync();
    return;
}

app.UseExceptionHandler();
app.UseCors();
app.UseRateLimiter();
app.UseOutputCache();
if (app.Environment.IsDevelopment()) app.MapOpenApi();
app.MapGet("/health/live", () => Results.Ok(new { status = "healthy" }));
app.MapGet("/health/ready", async (MobilityDbContext db, CancellationToken ct) =>
{
    try
    {
        return await db.Database.CanConnectAsync(ct) && !(await db.Database.GetPendingMigrationsAsync(ct)).Any()
            ? Results.Ok(new { status = "ready" }) : Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
    }
    catch (Exception) when (!ct.IsCancellationRequested)
    {
        return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
    }
});
var bikes = app.MapGroup("/api/v1/bikes").RequireRateLimiting("read-api").WithTags("Bike Salvador");
bikes.MapGet("/network", (BikeService service, CancellationToken ct) =>
    service.GetNetworkAsync(ct)).CacheOutput("bike-read");
bikes.MapGet("/stations", (BikeService service, CancellationToken ct) =>
    service.GetStationsAsync(ct)).CacheOutput("bike-read");
bikes.MapGet("/stations/{id}", async Task<Results<Ok<StationResponse>, NotFound>> (string id, BikeService service, CancellationToken ct) =>
{
    var station = await service.GetStationAsync(id, ct);
    return station is null ? TypedResults.NotFound() : TypedResults.Ok(station);
}).CacheOutput("bike-read");
bikes.MapGet("/summary", (BikeService service, CancellationToken ct) =>
    service.GetSummaryAsync(ct)).CacheOutput("bike-read");
bikes.MapGet("/stations/{id}/history", async Task<Results<Ok<StationHistoryResponse>, NotFound, BadRequest<string>>> (
    string id, DateTimeOffset from, DateTimeOffset to, int intervalMinutes, BikeService service, CancellationToken ct) =>
{
    if (!BikeService.IsValidHistoryRange(from, to, intervalMinutes))
        return TypedResults.BadRequest("Choose a range of at most 90 days and 2,048 buckets (15, 60 or 1440 minute intervals).");

    var history = await service.GetHistoryAsync(id, from.ToUniversalTime(), to.ToUniversalTime(), intervalMinutes, ct);
    return history is null ? TypedResults.NotFound() : TypedResults.Ok(history);
}).CacheOutput("bike-read");

bikes.MapGet("/heatmap/history", async Task<Results<Ok<HeatmapHistoryResponse>, BadRequest<string>>> (
    DateTimeOffset hour, BikeService service, CancellationToken ct) =>
{
    var history = await service.GetHeatmapHistoryAsync(hour, ct);
    return history is null
        ? TypedResults.BadRequest("Choose a completed UTC-aligned hour within the last 90 days.")
        : TypedResults.Ok(history);
}).CacheOutput("bike-read");

var traffic = app.MapGroup("/api/v1/traffic").WithTags("Traffic");
traffic.MapGet("/tiles/{z:int}/{x:int}/{y:int}", async (
    int z, int x, int y, TomTomTrafficClient client, HttpContext context, CancellationToken ct) =>
{
    var result = await client.FetchAsync(new TrafficTile(z, x, y), ct);
    context.Response.Headers.CacheControl = "no-store";
    if (result.Image is null) return Results.StatusCode(result.StatusCode);
    if (result.CacheSeconds > 0)
        context.Response.Headers.CacheControl = $"private, max-age={result.CacheSeconds}";
    return Results.File(result.Image, "image/png");
}).RequireRateLimiting("traffic-tiles")
    .Produces(200, contentType: "image/png")
    .Produces(400).Produces(429).Produces(502).Produces(503);

await app.RunAsync();
