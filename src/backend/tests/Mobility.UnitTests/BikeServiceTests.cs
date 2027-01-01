using Mobility.Application.Bikes;
using Mobility.Domain.Bikes;
using Xunit;

namespace Mobility.UnitTests;

public class BikeServiceTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 31, 21, 0, 0, TimeSpan.Zero);
    private static StationView Station(string id, int bikes, int docks, DateTimeOffset time) =>
        new(new(id, id, null, -12.99, -38.45, 10), new(id, bikes, docks, true, true, true, time));

    [Fact]
    public async Task SummaryExcludesStaleAndMissingObservations()
    {
        var data = new[] {
            Station("1", 5, 5, Now), Station("2", 0, 10, Now),
            Station("3", 10, 0, Now.AddMinutes(-10)), new StationView(new("4","4",null,-12,-38,5),null)
        };
        var result = await new BikeService(new FakeStore(data, new(Now, Now, Now, true)), new FakeClock())
            .GetNetworkAsync(default);
        Assert.Equal(4, result.Summary.Stations);
        Assert.Equal(2, result.Summary.OperationalStations);
        Assert.Equal(5, result.Summary.Bikes);
        Assert.Equal(15, result.Summary.Docks);
        Assert.Equal(1, result.Summary.Empty);
        Assert.Equal(2, result.Summary.StaleStations);
        Assert.Null(result.Stations.Single(s => s.Id == "4").Bikes);
        Assert.False(result.IsStale);
    }

    [Fact]
    public async Task FailedFetchKeepsRecentObservationsButMarksSourceDegraded()
    {
        var result = await new BikeService(new FakeStore(new[] { Station("1", 5, 5, Now) },
            new(Now, Now, Now, false)), new FakeClock()).GetNetworkAsync(default);
        Assert.True(result.IsStale);
        Assert.Equal(5, result.Summary.Bikes);
    }

    [Fact]
    public async Task StaleFeedDoesNotReportFreshCounts()
    {
        var result = await new BikeService(new FakeStore(new[] { Station("1", 5, 5, Now) },
            new(Now.AddHours(-1), Now.AddHours(-1), Now, false)), new FakeClock()).GetNetworkAsync(default);
        Assert.True(result.IsStale);
        Assert.True(result.Stations[0].IsStale);
        Assert.Equal(0, result.Summary.OperationalStations);
    }

    [Fact]
    public async Task StationLookupUsesSpecificQuery()
    {
        var fake = new FakeStore(new[] { Station("1", 5, 5, Now) }, new(Now, Now, Now, true));
        var service = new BikeService(fake, new FakeClock());
        Assert.Equal("1", (await service.GetStationAsync("1", default))!.Id);
        Assert.Null(await service.GetStationAsync("missing", default));
        Assert.Equal(0, fake.ListCalls);
    }

    [Fact]
    public async Task SummaryUsesAggregateQuery()
    {
        var fake = new FakeStore(new[] { Station("1", 5, 5, Now) }, new(Now, Now, Now, true));
        var summary = await new BikeService(fake, new FakeClock()).GetSummaryAsync(default);
        Assert.Equal(1, summary.Stations);
        Assert.Equal(0, fake.ListCalls);
        Assert.Equal(Now.AddMinutes(-5), fake.SummaryCutoff);
    }

    [Theory]
    [InlineData(-1, 15, false)]
    [InlineData(1, 15, true)]
    [InlineData(90, 15, false)]
    [InlineData(90, 60, false)]
    [InlineData(90, 1440, true)]
    [InlineData(91, 1440, false)]
    [InlineData(1, 7, false)]
    public void HistoryRangeHasBoundedPoints(int days, int interval, bool expected) =>
        Assert.Equal(expected, BikeService.IsValidHistoryRange(Now, Now.AddDays(days), interval));

    [Fact]
    public async Task HistoryRejectsUnboundedQueriesWithoutReadingStore()
    {
        var fake = new FakeStore([], new(null, null, null, false));
        await Assert.ThrowsAsync<ArgumentException>(() =>
            new BikeService(fake, new FakeClock()).GetHistoryAsync("1", Now.AddDays(-91), Now, 1440, default));
        Assert.Equal(0, fake.HistoryCalls);
    }

    private sealed class FakeClock : TimeProvider { public override DateTimeOffset GetUtcNow() => Now; }
    private sealed class FakeStore(IReadOnlyList<StationView> stations, FeedState state) : IBikeStore
    {
        public Task SaveAsync(BikeFeed feed, DateTimeOffset collectedAt, CancellationToken ct, DateTimeOffset? nextCollectionAt = null) => Task.CompletedTask;
        public Task RecordFailureAsync(DateTimeOffset attemptedAt, CancellationToken ct, DateTimeOffset? nextCollectionAt = null) => Task.CompletedTask;
        public int ListCalls { get; private set; }
        public int HistoryCalls { get; private set; }
        public DateTimeOffset SummaryCutoff { get; private set; }
        public Task<BikeNetworkSnapshot> GetNetworkSnapshotAsync(CancellationToken ct) =>
            Task.FromResult(new BikeNetworkSnapshot(stations, state));
        public Task<IReadOnlyList<StationView>> ListAsync(CancellationToken ct)
        {
            ListCalls++;
            return Task.FromResult(stations);
        }
        public Task<StationView?> GetStationAsync(string id, CancellationToken ct) =>
            Task.FromResult(stations.SingleOrDefault(s => s.Definition.Id == id));
        public Task<NetworkSummary> GetSummaryAsync(DateTimeOffset cutoff, bool feedStale, CancellationToken ct)
        {
            SummaryCutoff = cutoff;
            return Task.FromResult(new NetworkSummary(stations.Count, 0, 0, 0, 0, 0, 0));
        }
        public Task<IReadOnlyList<StationHistoryPoint>?> GetHistoryAsync(string id, DateTimeOffset from,
            DateTimeOffset to, int intervalMinutes, CancellationToken ct)
        {
            HistoryCalls++;
            return Task.FromResult<IReadOnlyList<StationHistoryPoint>?>([]);
        }
        public Task<FeedState> GetFeedStateAsync(CancellationToken ct) => Task.FromResult(state);
        public Task<DateTimeOffset?> GetNextCollectionAtAsync(CancellationToken ct) => Task.FromResult<DateTimeOffset?>(null);
    }
}
