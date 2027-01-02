using Microsoft.EntityFrameworkCore;
using Mobility.Domain.Bikes;
using Mobility.Infrastructure.Persistence;
using Npgsql;
using Xunit;

namespace Mobility.IntegrationTests;

public class PostgresBikeStoreTests
{
    [Fact]
    public async Task PersistsPostGisCoordinatesAndDeduplicatesObservations()
    {
        var connection = Environment.GetEnvironmentVariable("MOBILITY_TEST_DB") ??
            throw new InvalidOperationException("Set MOBILITY_TEST_DB to a dedicated mobility_test database.");
        if (new NpgsqlConnectionStringBuilder(connection).Database != "mobility_test")
            throw new InvalidOperationException("Only the dedicated mobility_test database is allowed.");
        var options = new DbContextOptionsBuilder<MobilityDbContext>()
            .UseNpgsql(connection, o => o.UseNetTopologySuite()).Options;
        await using var db = new MobilityDbContext(options);
        await db.Database.MigrateAsync();

        var id = "test-" + Guid.NewGuid().ToString("N");
        var latest = await db.FeedStates.AsNoTracking().Select(s => s.LastFeedUpdatedAt).SingleOrDefaultAsync();
        var now = DateTimeOffset.UtcNow;
        if (latest is not null && latest.Value >= now) now = latest.Value.AddSeconds(1);
        var metadata = new[] { new StationDefinition(id, "Test station", null, -12.995, -38.449, 10) };
        var status = new StationObservation(id, 4, 6, true, true, true, now);
        var feed = new BikeFeed(metadata, new[] { status }, now, 30);
        var store = new PostgresBikeStore(db);
        await store.SaveAsync(feed, now, default, now.AddMinutes(15));
        db.ChangeTracker.Clear();
        await store.SaveAsync(feed, now, default, now.AddMinutes(15));
        db.ChangeTracker.Clear();
        var next = now.AddMinutes(1);
        await store.SaveAsync(feed with { Observations = new[] { status with { Bikes = 3, Docks = 7, ReportedAt = next } }, UpdatedAt = next }, next, default);
        db.ChangeTracker.Clear();
        await store.SaveAsync(feed, next, default);
        db.ChangeTracker.Clear();
        var station = await db.Stations.Include(s => s.Status).SingleAsync(s => s.Id == id);
        Assert.Equal(4326, station.Location.SRID);
        Assert.Equal(-38.449, station.Location.X);
        Assert.Equal(-12.995, station.Location.Y);
        Assert.Equal(3, station.Status!.Bikes);
        Assert.Equal(2, await db.Snapshots.CountAsync(s => s.StationId == id));

        var snapshot = await store.GetNetworkSnapshotAsync(default);
        Assert.Single(snapshot.Stations);
        Assert.Equal(id, snapshot.Stations[0].Definition.Id);
        Assert.True(snapshot.Source.LastAttemptSucceeded);
        Assert.NotNull(await store.GetNextCollectionAtAsync(default));
        var detail = await store.GetStationAsync(id, default);
        Assert.Equal(3, detail!.Observation!.Bikes);
        Assert.Null(await store.GetStationAsync("missing", default));

        var summary = await store.GetSummaryAsync(next.AddMinutes(-5), false, default);
        Assert.Equal(1, summary.OperationalStations);
        Assert.Equal(3, summary.Bikes);
        Assert.Equal(7, summary.Docks);
        Assert.Equal(0, summary.StaleStations);
        Assert.Equal(1, (await store.GetSummaryAsync(next.AddMinutes(1), false, default)).StaleStations);
        Assert.Equal(1, (await store.GetSummaryAsync(next.AddMinutes(-5), true, default)).StaleStations);

        // A long gap must not generate fictional history points.
        var history = await store.GetHistoryAsync(id, now.AddMinutes(-1), next.AddHours(2), 15, default);
        Assert.NotNull(history);
        Assert.InRange(history.Count, 1, 2);
        Assert.Equal(2, history.Sum(p => p.Samples));
        Assert.Equal(7d, history.Sum(p => p.AverageBikes * p.Samples));
        Assert.Equal(13d, history.Sum(p => p.AverageDocks * p.Samples));
        Assert.Null(await store.GetHistoryAsync("missing", now, next, 15, default));

        await store.RecordFailureAsync(now, default);
        Assert.True((await store.GetFeedStateAsync(default)).LastAttemptSucceeded);
        await store.RecordFailureAsync(next.AddMinutes(1), default);
        Assert.False((await store.GetFeedStateAsync(default)).LastAttemptSucceeded);
        await store.SaveAsync(feed, now, default, now.AddMinutes(15));
        Assert.False((await store.GetFeedStateAsync(default)).LastAttemptSucceeded);

        // Use UTC 03:00 to verify that daily bins start at midnight in Bahia.
        var day = new DateTimeOffset(next.Year, next.Month, next.Day, 3, 0, 0, TimeSpan.Zero).AddDays(2);
        BikeStationSnapshot Sample(DateTimeOffset reportedAt, int bikes, int docks) =>
            new() { StationId = id, ReportedAt = reportedAt, CollectedAt = reportedAt,
                Bikes = bikes, Docks = docks, IsInstalled = true, IsRenting = true, IsReturning = true };
        db.Snapshots.AddRange(
            Sample(day.AddMinutes(1), 0, 10),
            Sample(day.AddMinutes(2), 10, 0),
            Sample(day.AddMinutes(3), 5, 5),
            Sample(day.AddDays(2), 3, 7));
        await db.SaveChangesAsync();

        var daily = await store.GetHistoryAsync(id, day, day.AddDays(3), 1440, default);
        Assert.NotNull(daily);
        Assert.Equal(2, daily.Count);
        var first = daily[0];
        Assert.Equal(day, first.BucketStart);
        Assert.Equal(3, first.Samples);
        Assert.Equal(5, first.AverageBikes);
        Assert.Equal(5, first.AverageDocks);
        Assert.Equal(0, first.MinBikes);
        Assert.Equal(10, first.MaxBikes);
        Assert.Equal(0, first.MinDocks);
        Assert.Equal(10, first.MaxDocks);
        Assert.Equal(1, first.EmptySamples);
        Assert.Equal(1, first.FullSamples);
        Assert.Equal(day.AddDays(2), daily[1].BucketStart);

        var heatmap = Assert.Single(await store.GetHeatmapHistoryAsync(day, day.AddHours(1), default));
        Assert.Equal(id, heatmap.StationId);
        Assert.Equal(-38.449, heatmap.Longitude);
        Assert.Equal(-12.995, heatmap.Latitude);
        Assert.Equal(5d, heatmap.AverageBikes);
        Assert.Equal(5d, heatmap.AverageDocks);
        Assert.Equal(3, heatmap.BikeSamples);
        Assert.Equal(3, heatmap.DockSamples);
        Assert.Empty(await store.GetHeatmapHistoryAsync(day.AddHours(1), day.AddHours(2), default));

        var partial = await store.GetHistoryAsync(id, day.AddMinutes(2), day.AddMinutes(3), 60, default);
        var point = Assert.Single(partial!);
        Assert.Equal(day, point.BucketStart);
        Assert.Equal(10, point.MinBikes);
        Assert.Equal(1, point.FullSamples);
        Assert.Equal(0, point.EmptySamples);
    }
}
