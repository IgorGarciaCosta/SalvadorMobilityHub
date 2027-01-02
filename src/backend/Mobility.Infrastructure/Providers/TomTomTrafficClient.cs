using System.Net;
using Microsoft.Extensions.Configuration;

namespace Mobility.Infrastructure.Providers;

public sealed record TrafficTileResponse(int StatusCode, byte[]? Image = null, int CacheSeconds = 0);

public sealed class TomTomTrafficClient(HttpClient http, IConfiguration configuration, TrafficTileBudget budget)
{
    public const int MaxImageBytes = 1024 * 1024;
    private const int MaxClientCacheSeconds = 120;
    private const string ApiKeyHeader = "TomTom-Api-Key";
    public bool IsConfigured => !string.IsNullOrWhiteSpace(configuration["TomTom:ApiKey"]);

    public async Task<TrafficTileResponse> FetchAsync(TrafficTile tile, CancellationToken ct)
    {
        if (!tile.IsInCoverage()) return new(400);
        if (!IsConfigured) return new(503);
        if (!budget.TryAcquire()) return new(429);

        // Keep the secret out of URLs, the browser, and server request logs.
        using var request = new HttpRequestMessage(HttpMethod.Get,
            $"maps/orbis/traffic/flow/raster/tile/{tile.Z}/{tile.X}/{tile.Y}?style=light&tileSize=256");
        request.Headers.Add(ApiKeyHeader, configuration["TomTom:ApiKey"]);
        request.Headers.Add("TomTom-Api-Version", "2");
        request.Headers.Accept.ParseAdd("image/png");

        try
        {
            using var response = await http.SendAsync(request, ct);
            if (response.StatusCode == HttpStatusCode.TooManyRequests) return new(429);
            if (!response.IsSuccessStatusCode ||
                response.Content.Headers.ContentType?.MediaType != "image/png") return new(502);

            var image = await response.Content.ReadAsByteArrayAsync(ct);
            if (image.Length is < 8 or > MaxImageBytes ||
                !image.AsSpan(0, 8).SequenceEqual(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }))
                return new(502);

            // Only the requesting browser may cache a tile, within the upstream TTL.
            var cache = response.Headers.CacheControl;
            var seconds = cache is { NoStore: false, NoCache: false, MaxAge: { } maxAge }
                ? (int)Math.Clamp(maxAge.TotalSeconds, 0, MaxClientCacheSeconds) : 0;
            return new(200, image, seconds);
        }
        catch (HttpRequestException) { return new(502); }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { return new(503); }
    }
}
