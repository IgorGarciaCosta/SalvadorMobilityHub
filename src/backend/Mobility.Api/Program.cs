using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Mobility.Application.Bikes;
using Mobility.Infrastructure.Ingestion;
using Mobility.Infrastructure.Persistence;
using Mobility.Infrastructure.Providers;

var collectOnce = args.Contains("--collect-once", StringComparer.Ordinal);
var builder = WebApplication.CreateBuilder(args.Where(x => x != "--collect-once").ToArray());
builder.Services.AddProblemDetails();
builder.Services.AddOpenApi();
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.Converters.Add(new JsonStringEnumConverter()));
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
builder.Services.AddScoped<BikeService>();
builder.Services.AddHttpClient<IBikeFeedProvider, GbfsClient>((services, http) =>
{
    var options = services.GetRequiredService<Microsoft.Extensions.Options.IOptions<GbfsOptions>>().Value;
    http.BaseAddress = new Uri(options.BaseUrl.TrimEnd('/') + "/");
    http.Timeout = TimeSpan.FromSeconds(20);
    http.DefaultRequestHeaders.UserAgent.ParseAdd("SalvadorMobilityHub/0.1 (+https://github.com/IgorGarciaCosta/SalvadorMobilityHub)");
});
builder.Services.AddSingleton<BikeIngestionService>();
if (!collectOnce && builder.Configuration.GetValue("Gbfs:BackgroundEnabled", true))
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
});

var app = builder.Build();
app.UseExceptionHandler();
app.UseCors();
app.UseRateLimiter();

if (app.Configuration.GetValue<bool>("Database:ApplyMigrations"))
{
    await using var scope = app.Services.CreateAsyncScope();
    await scope.ServiceProvider.GetRequiredService<MobilityDbContext>().Database.MigrateAsync();
}

if (collectOnce)
{
    // A one-shot process can be scheduled externally without keeping the web service awake.
    var result = await app.Services.GetRequiredService<BikeIngestionService>().CollectAsync(false, default);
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

var refreshOnRead = app.Configuration.GetValue<bool>("Gbfs:RefreshOnRead");
async Task<BikeNetworkResponse> ReadNetwork(BikeService service, BikeIngestionService ingestion, CancellationToken ct)
{
    if (refreshOnRead) await ingestion.CollectAsync(true, ct);
    return await service.GetNetworkAsync(ct);
}

if (app.Environment.IsDevelopment()) app.MapOpenApi();
app.MapGet("/health/live", () => Results.Ok(new { status = "healthy" }));
app.MapGet("/health/ready", async (MobilityDbContext db, CancellationToken ct) =>
    await db.Database.CanConnectAsync(ct) ? Results.Ok(new { status = "ready" }) :
        Results.StatusCode(StatusCodes.Status503ServiceUnavailable));
var bikes = app.MapGroup("/api/v1/bikes").RequireRateLimiting("read-api").WithTags("Bike Salvador");
bikes.MapGet("/network", (BikeService service, BikeIngestionService ingestion, CancellationToken ct) =>
    ReadNetwork(service, ingestion, ct));
bikes.MapGet("/stations", async (BikeService service, BikeIngestionService ingestion, CancellationToken ct) =>
    (await ReadNetwork(service, ingestion, ct)).Stations);
bikes.MapGet("/stations/{id}", async (string id, BikeService service, BikeIngestionService ingestion, CancellationToken ct) =>
{
    var station = (await ReadNetwork(service, ingestion, ct)).Stations.FirstOrDefault(s => s.Id == id);
    return station is null ? Results.NotFound() : Results.Ok(station);
});
bikes.MapGet("/summary", async (BikeService service, BikeIngestionService ingestion, CancellationToken ct) =>
    (await ReadNetwork(service, ingestion, ct)).Summary);

await app.RunAsync();
