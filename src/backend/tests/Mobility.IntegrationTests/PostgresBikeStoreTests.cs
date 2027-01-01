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
        await store.SaveAsync(feed, now, default);
        db.ChangeTracker.Clear();
        await store.SaveAsync(feed, now, default);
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
    }
}
