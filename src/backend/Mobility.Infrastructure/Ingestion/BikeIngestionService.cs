using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Mobility.Application.Bikes;
using Mobility.Infrastructure.Providers;

namespace Mobility.Infrastructure.Ingestion;

public sealed record CollectionResult(bool Succeeded, int TtlSeconds);

/// <summary>Collection is shared by the local worker and scheduled command, not HTTP requests.</summary>
public sealed class BikeIngestionService(IServiceScopeFactory scopes, IOptions<GbfsOptions> options,
    TimeProvider clock, ILogger<BikeIngestionService> logger)
{
    private readonly SemaphoreSlim gate = new(1, 1);
    private DateTimeOffset nextAllowedAt = DateTimeOffset.MinValue;

    public async Task<CollectionResult> CollectAsync(bool respectInterval, CancellationToken ct)
    {
        await gate.WaitAsync(ct);
        var interval = options.Value.PollIntervalSeconds;
        var attemptedAt = clock.GetUtcNow();
        try
        {
            if (respectInterval && attemptedAt < nextAllowedAt)
                return new(true, (int)Math.Ceiling((nextAllowedAt - attemptedAt).TotalSeconds));

            using var scope = scopes.CreateScope();
            var store = scope.ServiceProvider.GetRequiredService<IBikeStore>();
            var provider = scope.ServiceProvider.GetRequiredService<IBikeFeedProvider>();
            if (respectInterval)
            {
                var state = await store.GetFeedStateAsync(ct);
                var persisted = await store.GetNextCollectionAtAsync(ct);
                var minNext = state.LastAttemptAt?.AddSeconds(interval);
                var next = persisted > minNext || minNext is null ? persisted : minNext;
                if (next is { } allowedAt && attemptedAt < allowedAt)
                {
                    nextAllowedAt = allowedAt;
                    logger.LogInformation("Skipping {Feed}: provider polling interval has not elapsed.", provider.Identity.Id);
                    return new(true, (int)Math.Ceiling((allowedAt - attemptedAt).TotalSeconds));
                }
            }

            var feed = await provider.FetchAsync(ct);
            var collectedAt = clock.GetUtcNow();
            var ttl = Math.Max(interval, feed.TtlSeconds);
            nextAllowedAt = collectedAt.AddSeconds(ttl);
            await store.SaveAsync(feed, collectedAt, ct, nextAllowedAt);
            logger.LogInformation("Feed {Feed} sync succeeded: {Stations} stations, {Observations} observations.",
                provider.Identity.Id, feed.Stations.Count, feed.Observations.Count);
            return new(true, ttl);
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
        catch (Exception ex)
        {
            nextAllowedAt = clock.GetUtcNow().AddSeconds(interval);
            logger.LogWarning(ex, "Bike feed sync failed. Keeping the last known data.");
            try
            {
                using var scope = scopes.CreateScope();
                await scope.ServiceProvider.GetRequiredService<IBikeStore>()
                    .RecordFailureAsync(attemptedAt, ct, nextAllowedAt);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
            catch (Exception error) { logger.LogWarning(error, "Could not persist source health."); }
            return new(false, interval);
        }
        finally { gate.Release(); }
    }
}
