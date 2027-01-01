using Microsoft.EntityFrameworkCore;
using Mobility.Application.Bikes;
using Mobility.Domain.Bikes;
using NetTopologySuite.Geometries;

namespace Mobility.Infrastructure.Persistence;

public sealed class PostgresBikeStore(MobilityDbContext db) : IBikeStore
{
    private const string FeedId = "bike-salvador";

    public async Task SaveAsync(BikeFeed feed, DateTimeOffset collectedAt, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        // Serialize writers so a second API replica cannot ingest the same feed concurrently.
        await db.Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(6872401)", ct);
        var state = await GetOrCreateStateAsync(ct);
        state.LastAttemptAt = collectedAt;
        state.LastAttemptSucceeded = true;
        state.LastSuccessAt = collectedAt;
        if (state.LastFeedUpdatedAt is not null && Truncate(feed.UpdatedAt) < state.LastFeedUpdatedAt)
        {
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return;
        }

        var stations = await db.Stations.Include(s => s.Status).ToDictionaryAsync(s => s.Id, ct);
        var listedIds = feed.Stations.Select(s => s.Id).ToHashSet();
        foreach (var station in stations.Values)
            station.IsListed = listedIds.Contains(station.Id);

        foreach (var item in feed.Stations)
        {
            if (!stations.TryGetValue(item.Id, out var row))
            {
                row = new BikeStation { Id = item.Id };
                db.Stations.Add(row);
                stations.Add(item.Id, row);
            }
            row.Name = item.Name;
            row.Address = item.Address;
            row.Location = new Point(item.Longitude, item.Latitude) { SRID = 4326 };
            row.Capacity = item.Capacity;
            row.IsListed = true;
        }

        foreach (var item in feed.Observations)
        {
            var station = stations[item.StationId];
            var reportedAt = Truncate(item.ReportedAt);
            // The provider timestamp, not polling time, is the idempotency key.
            if (station.Status is null || reportedAt > station.Status.ReportedAt)
            {
                if (station.Status is null)
                    station.Status = new BikeStationStatus { StationId = station.Id };
                var status = station.Status;
                status.Bikes = item.Bikes;
                status.Docks = item.Docks;
                status.IsInstalled = item.IsInstalled;
                status.IsRenting = item.IsRenting;
                status.IsReturning = item.IsReturning;
                status.ReportedAt = reportedAt;
                db.Snapshots.Add(new BikeStationSnapshot
                {
                    StationId = station.Id, ReportedAt = reportedAt, CollectedAt = collectedAt,
                    Bikes = item.Bikes, Docks = item.Docks, IsInstalled = item.IsInstalled,
                    IsRenting = item.IsRenting, IsReturning = item.IsReturning
                });
            }
        }
        state.LastFeedUpdatedAt = Truncate(feed.UpdatedAt);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
    }

    public async Task RecordFailureAsync(DateTimeOffset attemptedAt, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        await db.Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(6872401)", ct);
        var state = await GetOrCreateStateAsync(ct);
        state.LastAttemptAt = attemptedAt;
        state.LastAttemptSucceeded = false;
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
    }

    // PostgreSQL stores timestamps at microsecond precision.
    private static DateTimeOffset Truncate(DateTimeOffset value) => new(value.UtcTicks - value.UtcTicks % 10, TimeSpan.Zero);

    private async Task<BikeFeedState> GetOrCreateStateAsync(CancellationToken ct)
    {
        var state = await db.FeedStates.SingleOrDefaultAsync(s => s.Id == FeedId, ct);
        if (state is not null) return state;
        state = new BikeFeedState { Id = FeedId };
        db.FeedStates.Add(state);
        return state;
    }

    public async Task<IReadOnlyList<StationView>> ListAsync(CancellationToken ct)
    {
        var stations = await db.Stations.AsNoTracking().Include(s => s.Status)
            .Where(s => s.IsListed).ToListAsync(ct);
        return stations.Select(s => new StationView(
            new(s.Id, s.Name, s.Address, s.Location.Y, s.Location.X, s.Capacity),
            s.Status is null ? null : new(s.Id, s.Status.Bikes, s.Status.Docks, s.Status.IsInstalled,
                s.Status.IsRenting, s.Status.IsReturning, s.Status.ReportedAt))).ToArray();
    }

    public async Task<FeedState> GetFeedStateAsync(CancellationToken ct)
    {
        var state = await db.FeedStates.AsNoTracking().SingleOrDefaultAsync(s => s.Id == FeedId, ct);
        return state is null ? new(null, null, null, false) :
            new(state.LastSuccessAt, state.LastFeedUpdatedAt, state.LastAttemptAt, state.LastAttemptSucceeded);
    }
}
