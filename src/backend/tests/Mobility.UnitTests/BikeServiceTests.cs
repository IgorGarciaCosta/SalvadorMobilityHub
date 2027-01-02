using System.Text.Json;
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

    [Theory]
    [InlineData(5)]
    [InlineData(20)]
    [InlineData(65)]
    public async Task FreshnessWindowIncludesBoundaryButExcludesOlderObservations(int minutes)
    {
        var cutoff = Now.AddMinutes(-minutes);
        var fake = new FakeStore(new[] {
            Station("boundary", 5, 5, cutoff),
            Station("expired", 5, 5, cutoff.AddSeconds(-1))
        }, new(cutoff, cutoff, Now, true));
        var service = new BikeService(fake, new FakeClock(), minutes);
        var network = await service.GetNetworkAsync(default);
        Assert.False(network.IsStale);
        Assert.Equal(1, network.Summary.OperationalStations);
        Assert.Equal(1, network.Summary.StaleStations);
        Assert.False((await service.GetStationAsync("boundary", default))!.IsStale);
        Assert.True((await service.GetStationAsync("expired", default))!.IsStale);
        Assert.Equal(network.Stations, await service.GetStationsAsync(default));
        await service.GetSummaryAsync(default);
        Assert.Equal(cutoff, fake.SummaryCutoff);
        Assert.False(fake.SummaryFeedStale);
    }

    [Theory]
    [InlineData(20, true)]
    [InlineData(20, false)]
    [InlineData(65, true)]
    [InlineData(65, false)]
    public async Task ExpiredProviderTimestampOrCollectionMarksNetworkStale(int minutes, bool providerExpired)
    {
        var cutoff = Now.AddMinutes(-minutes);
        var expired = cutoff.AddSeconds(-1);
        var state = new FeedState(providerExpired ? expired : Now, providerExpired ? Now : expired, Now, true);
        var fake = new FakeStore(new[] { Station("1", 5, 5, Now) }, state);
        var service = new BikeService(fake, new FakeClock(), minutes);
        var network = await service.GetNetworkAsync(default);
        Assert.True(network.IsStale);
        Assert.True(network.Stations[0].IsStale);
        Assert.Equal(0, network.Summary.OperationalStations);
        await service.GetSummaryAsync(default);
        Assert.True(fake.SummaryFeedStale);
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

    [Theory]
    [InlineData(0, 24, 60, 24)]
    [InlineData(30, 24, 60, 25)]
    [InlineData(0, 168, 60, 168)]
    [InlineData(0, 720, 1440, 31)]
    [InlineData(360, 24, 1440, 1)]
    public async Task HistoryCoverageCountsUtcAlignedBuckets(int offsetMinutes, int hours,
        int intervalMinutes, int expectedBuckets)
    {
        var from = Now.AddMinutes(offsetMinutes);
        var fake = new FakeStore([], new(null, null, null, false));
        var result = await new BikeService(fake, new FakeClock())
            .GetHistoryAsync("1", from, from.AddHours(hours), intervalMinutes, default);
        Assert.NotNull(result);
        Assert.Equal(expectedBuckets, result.ExpectedBuckets);
        Assert.Equal(0, result.ObservedBuckets);
        Assert.Equal(0, result.TotalSamples);
        Assert.Empty(result.Points);
    }

    [Fact]
    public async Task HistoryReportsOnlyObservedBucketsAndSerializesCoverage()
    {
        var points = new StationHistoryPoint[] {
            new(Now, 4.0, 6.0, 3, 0, 8, 2, 10, 1, 0),
            new(Now.AddHours(2), 10, 0, 1, 10, 10, 0, 0, 0, 1)
        };
        var fake = new FakeStore([], new(null, null, null, false)) { HistoryPoints = points };
        var response = await new BikeService(fake, new FakeClock())
            .GetHistoryAsync("1", Now, Now.AddHours(3), 60, default);
        Assert.NotNull(response);
        Assert.Equal(3, response.ExpectedBuckets);
        Assert.Equal(2, response.ObservedBuckets);
        Assert.Equal(4, response.TotalSamples);
        Assert.Equal(points, response.Points);

        var json = JsonSerializer.SerializeToElement(response, JsonSerializerOptions.Web);
        Assert.Equal(3, json.GetProperty("expectedBuckets").GetInt32());
        Assert.Equal(2, json.GetProperty("observedBuckets").GetInt32());
        Assert.Equal(4, json.GetProperty("totalSamples").GetInt32());
        var first = json.GetProperty("points")[0];
        Assert.Equal(0, first.GetProperty("minBikes").GetInt32());
        Assert.Equal(8, first.GetProperty("maxBikes").GetInt32());
        Assert.Equal(1, first.GetProperty("emptySamples").GetInt32());
        Assert.Equal(0, first.GetProperty("fullSamples").GetInt32());
    }

    [Fact]
    public void HistoryLimitUsesActualBucketAlignment()
    {
        var duration = TimeSpan.FromMinutes(2048 * 15);
        Assert.True(BikeService.IsValidHistoryRange(Now, Now + duration, 15));
        var unaligned = Now.AddMinutes(1);
        Assert.False(BikeService.IsValidHistoryRange(unaligned, unaligned + duration, 15));
    }

    [Fact]
    public async Task HeatmapUsesCompletedAlignedHoursOnly()
    {
        var fake = new FakeStore([], new(null, null, null, false));
        var service = new BikeService(fake, new FakeClock());
        var hour = new DateTimeOffset(Now.Year, Now.Month, Now.Day, Now.Hour, 0, 0, TimeSpan.Zero);
        Assert.Null(await service.GetHeatmapHistoryAsync(hour, default));
        Assert.Null(await service.GetHeatmapHistoryAsync(hour.AddMinutes(-30), default));
        Assert.Null(await service.GetHeatmapHistoryAsync(hour.AddDays(-91), default));
        Assert.Equal(0, fake.HeatmapCalls);
        var result = await service.GetHeatmapHistoryAsync(hour.AddHours(-1), default);
        Assert.NotNull(result);
        Assert.Equal(hour, result.To);
        Assert.Empty(result.Stations);
        Assert.Equal(1, fake.HeatmapCalls);
    }

    private sealed class FakeClock : TimeProvider { public override DateTimeOffset GetUtcNow() => Now; }
    private sealed class FakeStore(IReadOnlyList<StationView> stations, FeedState state) : IBikeStore
    {
        public Task SaveAsync(BikeFeed feed, DateTimeOffset collectedAt, CancellationToken ct, DateTimeOffset? nextCollectionAt = null) => Task.CompletedTask;
        public Task RecordFailureAsync(DateTimeOffset attemptedAt, CancellationToken ct, DateTimeOffset? nextCollectionAt = null) => Task.CompletedTask;
        public int ListCalls { get; private set; }
        public int HistoryCalls { get; private set; }
        public IReadOnlyList<StationHistoryPoint>? HistoryPoints { get; init; } = [];
        public DateTimeOffset SummaryCutoff { get; private set; }
        public bool SummaryFeedStale { get; private set; }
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
            SummaryFeedStale = feedStale;
            return Task.FromResult(new NetworkSummary(stations.Count, 0, 0, 0, 0, 0, 0));
        }
        public Task<IReadOnlyList<StationHistoryPoint>?> GetHistoryAsync(string id, DateTimeOffset from,
            DateTimeOffset to, int intervalMinutes, CancellationToken ct)
        {
            HistoryCalls++;
            return Task.FromResult(HistoryPoints);
        }
        public int HeatmapCalls { get; private set; }
        public Task<IReadOnlyList<HeatmapPoint>> GetHeatmapHistoryAsync(DateTimeOffset from, DateTimeOffset to, CancellationToken ct)
        {
            HeatmapCalls++;
            return Task.FromResult<IReadOnlyList<HeatmapPoint>>([]);
        }
        public Task<FeedState> GetFeedStateAsync(CancellationToken ct) => Task.FromResult(state);
        public Task<DateTimeOffset?> GetNextCollectionAtAsync(CancellationToken ct) => Task.FromResult<DateTimeOffset?>(null);
    }
}
