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

    private sealed class FakeClock : TimeProvider { public override DateTimeOffset GetUtcNow() => Now; }
    private sealed class FakeStore(IReadOnlyList<StationView> stations, FeedState state) : IBikeStore
    {
        public Task SaveAsync(BikeFeed feed, DateTimeOffset collectedAt, CancellationToken ct) => Task.CompletedTask;
        public Task RecordFailureAsync(DateTimeOffset attemptedAt, CancellationToken ct) => Task.CompletedTask;
        public Task<IReadOnlyList<StationView>> ListAsync(CancellationToken ct) => Task.FromResult(stations);
        public Task<FeedState> GetFeedStateAsync(CancellationToken ct) => Task.FromResult(state);
    }
}
