using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Mobility.Application.Bikes;
using Mobility.Domain.Bikes;
using Mobility.Infrastructure.Ingestion;
using Mobility.Infrastructure.Providers;
using Xunit;

namespace Mobility.UnitTests;

public sealed class BikeIngestionServiceTests
{
    [Fact]
    public async Task PreservesProviderTtlAcrossSeparateCollectionProcesses()
    {
        var clock = new MutableClock();
        var store = new MemoryStore();
        var provider = new TestProvider(clock);
        using var services = new ServiceCollection()
            .AddSingleton<IBikeStore>(store)
            .AddSingleton<IBikeFeedProvider>(provider)
            .BuildServiceProvider();

        BikeIngestionService NewCollector() => new(services.GetRequiredService<IServiceScopeFactory>(),
            Options.Create(new GbfsOptions { PollIntervalSeconds = 60 }), clock,
            NullLogger<BikeIngestionService>.Instance);

        var first = await NewCollector().CollectAsync(true, default);
        Assert.True(first.Succeeded);
        Assert.Equal(300, first.TtlSeconds);
        Assert.Equal(clock.Now.AddMinutes(5), store.Next);
        clock.Now = clock.Now.AddMinutes(2);
        var skipped = await NewCollector().CollectAsync(true, default);
        Assert.True(skipped.Succeeded);
        Assert.Equal(180, skipped.TtlSeconds);
        Assert.Equal(1, provider.Fetches);
        Assert.Equal(1, store.Saves);
        clock.Now = clock.Now.AddMinutes(3);
        Assert.True((await NewCollector().CollectAsync(true, default)).Succeeded);
        Assert.Equal(2, provider.Fetches);
        Assert.Equal(2, store.Saves);
    }

    [Fact]
    public async Task FailedCollectionPreservesPreviousObservationsAndEnforcesRetryInterval()
    {
        var clock = new MutableClock();
        var store = new MemoryStore();
        var provider = new TestProvider(clock) { Fail = true };
        using var services = new ServiceCollection()
            .AddSingleton<IBikeStore>(store)
            .AddSingleton<IBikeFeedProvider>(provider)
            .BuildServiceProvider();
        var collector = new BikeIngestionService(services.GetRequiredService<IServiceScopeFactory>(),
            Options.Create(new GbfsOptions()), clock, NullLogger<BikeIngestionService>.Instance);

        Assert.False((await collector.CollectAsync(true, default)).Succeeded);
        Assert.Equal(0, store.Saves);
        Assert.Equal(1, store.Failures);
        Assert.Equal(clock.Now.AddMinutes(1), store.Next);
        await collector.CollectAsync(true, default);
        Assert.Equal(1, provider.Fetches);
    }

    private sealed class MutableClock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = DateTimeOffset.Parse("2027-01-01T00:00:00Z");
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private sealed class TestProvider(MutableClock clock) : IBikeFeedProvider
    {
        public MobilityFeedIdentity Identity => BikeFeedIdentity.Salvador;
        public int Fetches { get; private set; }
        public bool Fail { get; set; }
        public Task<BikeFeed> FetchAsync(CancellationToken ct)
        {
            Fetches++;
            return Fail ? Task.FromException<BikeFeed>(new HttpRequestException("Provider unavailable"))
                : Task.FromResult(new BikeFeed([], [], clock.Now, 300));
        }
    }

    private sealed class MemoryStore : IBikeStore
    {
        private FeedState state = new(null, null, null, false);
        public DateTimeOffset? Next { get; private set; }
        public int Saves { get; private set; }
        public int Failures { get; private set; }
        public Task SaveAsync(BikeFeed feed, DateTimeOffset collectedAt, CancellationToken ct, DateTimeOffset? nextCollectionAt = null)
        {
            Saves++;
            Next = nextCollectionAt;
            state = new(collectedAt, feed.UpdatedAt, collectedAt, true);
            return Task.CompletedTask;
        }
        public Task RecordFailureAsync(DateTimeOffset attemptedAt, CancellationToken ct, DateTimeOffset? nextCollectionAt = null)
        {
            Failures++;
            Next = nextCollectionAt;
            state = state with { LastAttemptAt = attemptedAt, LastAttemptSucceeded = false };
            return Task.CompletedTask;
        }
        public Task<IReadOnlyList<HeatmapPoint>> GetHeatmapHistoryAsync(DateTimeOffset from, DateTimeOffset to, CancellationToken ct) =>
            Task.FromResult<IReadOnlyList<HeatmapPoint>>([]);
        public Task<FeedState> GetFeedStateAsync(CancellationToken ct) => Task.FromResult(state);
        public Task<DateTimeOffset?> GetNextCollectionAtAsync(CancellationToken ct) => Task.FromResult(Next);
        public Task<BikeNetworkSnapshot> GetNetworkSnapshotAsync(CancellationToken ct) => throw new NotSupportedException();
        public Task<IReadOnlyList<StationView>> ListAsync(CancellationToken ct) => throw new NotSupportedException();
        public Task<StationView?> GetStationAsync(string id, CancellationToken ct) => throw new NotSupportedException();
        public Task<NetworkSummary> GetSummaryAsync(DateTimeOffset cutoff, bool feedStale, CancellationToken ct) => throw new NotSupportedException();
        public Task<IReadOnlyList<StationHistoryPoint>?> GetHistoryAsync(string id, DateTimeOffset from,
            DateTimeOffset to, int intervalMinutes, CancellationToken ct) => throw new NotSupportedException();
    }
}
