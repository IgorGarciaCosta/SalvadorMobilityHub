using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Mobility.Application.Bikes;
using Mobility.Infrastructure.Providers;

namespace Mobility.Infrastructure.Ingestion;

public sealed record CollectionResult(bool Succeeded, int TtlSeconds);

/// <summary>Shares one collection pipeline between the local worker, on-demand API and scheduled job.</summary>
public sealed class BikeIngestionService(IServiceScopeFactory scopes, IOptions<GbfsOptions> options,
    TimeProvider clock, ILogger<BikeIngestionService> logger)
{
    private readonly SemaphoreSlim gate = new(1, 1);
    private DateTimeOffset nextAllowedAt = DateTimeOffset.MinValue;

    public async Task<CollectionResult> CollectAsync(bool respectInterval, CancellationToken ct)
    {
        await gate.WaitAsync(ct);
        var interval = options.Value.PollIntervalSeconds;
        try
        {
            if (respectInterval && clock.GetUtcNow() < nextAllowedAt)
                return new(true, interval);

            using var scope = scopes.CreateScope();
            var store = scope.ServiceProvider.GetRequiredService<IBikeStore>();
            if (respectInterval)
            {
                var state = await store.GetFeedStateAsync(ct);
                if (state.LastAttemptAt is { } last && clock.GetUtcNow() - last < TimeSpan.FromSeconds(interval))
                {
                    nextAllowedAt = last.AddSeconds(interval);
                    return new(true, interval);
                }
            }

            var feed = await scope.ServiceProvider.GetRequiredService<IBikeFeedProvider>().FetchAsync(ct);
            await store.SaveAsync(feed, clock.GetUtcNow(), ct);
            var ttl = Math.Max(interval, feed.TtlSeconds);
            nextAllowedAt = clock.GetUtcNow().AddSeconds(ttl);
            logger.LogInformation("GBFS sync succeeded: {Stations} stations, {Observations} observations.",
                feed.Stations.Count, feed.Observations.Count);
            return new(true, ttl);
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
        catch (Exception ex)
        {
            nextAllowedAt = clock.GetUtcNow().AddSeconds(interval);
            logger.LogWarning(ex, "GBFS sync failed. Keeping the last known data.");
            try
            {
                using var scope = scopes.CreateScope();
                await scope.ServiceProvider.GetRequiredService<IBikeStore>()
                    .RecordFailureAsync(clock.GetUtcNow(), ct);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
            catch (Exception error) { logger.LogWarning(error, "Could not persist source health."); }
            return new(false, interval);
        }
        finally { gate.Release(); }
    }
}
