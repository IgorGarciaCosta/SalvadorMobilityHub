using System.Data;
using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using Mobility.Application.Bikes;
using Mobility.Domain.Bikes;
using NetTopologySuite.Geometries;

namespace Mobility.Infrastructure.Persistence;

public sealed class PostgresBikeStore(MobilityDbContext db) : IBikeStore
{
    private static readonly string FeedId = BikeFeedIdentity.Salvador.Id;

    public async Task SaveAsync(BikeFeed feed, DateTimeOffset collectedAt, CancellationToken ct, DateTimeOffset? nextCollectionAt = null)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        // Serialize writers so a second API replica cannot ingest the same feed concurrently.
        await db.Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(6872401)", ct);
        var state = await GetOrCreateStateAsync(ct);
        var attemptTime = Truncate(collectedAt);
        // An older completion must not overwrite the outcome of a more recent attempt.
        if (state.LastAttemptAt is null || state.LastAttemptAt <= attemptTime)
        {
            state.LastAttemptAt = attemptTime;
            state.LastAttemptSucceeded = true;
            if (nextCollectionAt is { } next && (state.NextCollectionAt is null || next > state.NextCollectionAt))
                state.NextCollectionAt = Truncate(next);
        }
        if (state.LastSuccessAt is null || state.LastSuccessAt < attemptTime)
            state.LastSuccessAt = attemptTime;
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

    public async Task RecordFailureAsync(DateTimeOffset attemptedAt, CancellationToken ct, DateTimeOffset? nextCollectionAt = null)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        await db.Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(6872401)", ct);
        var state = await GetOrCreateStateAsync(ct);
        var attemptTime = Truncate(attemptedAt);
        if (state.LastAttemptAt is null || state.LastAttemptAt < attemptTime)
        {
            state.LastAttemptAt = attemptTime;
            state.LastAttemptSucceeded = false;
            if (nextCollectionAt is { } next && (state.NextCollectionAt is null || next > state.NextCollectionAt))
                state.NextCollectionAt = Truncate(next);
        }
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

    private static readonly Expression<Func<BikeStation, StationView>> StationProjection = s =>
        new(new(s.Id, s.Name, s.Address, s.Location.Y, s.Location.X, s.Capacity),
            s.Status == null ? null : new(s.Id, s.Status.Bikes, s.Status.Docks, s.Status.IsInstalled,
                s.Status.IsRenting, s.Status.IsReturning, s.Status.ReportedAt));

    private IQueryable<BikeStation> ListedStations => db.Stations.AsNoTracking().Where(s => s.IsListed);

    public async Task<BikeNetworkSnapshot> GetNetworkSnapshotAsync(CancellationToken ct)
    {
        // Keep metadata, observations and feed health from the same committed collection.
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.RepeatableRead, ct);
        var stations = await ListAsync(ct);
        var source = await GetFeedStateAsync(ct);
        await transaction.CommitAsync(ct);
        return new(stations, source);
    }

    public async Task<IReadOnlyList<StationView>> ListAsync(CancellationToken ct) =>
        await ListedStations.Select(StationProjection).ToListAsync(ct);

    public Task<StationView?> GetStationAsync(string id, CancellationToken ct) =>
        ListedStations.Where(s => s.Id == id).Select(StationProjection).SingleOrDefaultAsync(ct);

    public async Task<NetworkSummary> GetSummaryAsync(DateTimeOffset cutoff, bool feedStale, CancellationToken ct)
    {
        if (feedStale)
        {
            var count = await ListedStations.CountAsync(ct);
            return new(count, 0, 0, 0, 0, 0, count);
        }

        // Aggregate in PostgreSQL instead of loading coordinates and all station metadata.
        var result = await ListedStations
            .Select(s => new
            {
                Stale = s.Status == null || s.Status.ReportedAt < cutoff,
                Operational = s.Status != null && s.Status.ReportedAt >= cutoff &&
                    s.Status.IsInstalled && s.Status.IsRenting && s.Status.IsReturning,
                Bikes = s.Status == null ? 0 : s.Status.Bikes,
                Docks = s.Status == null ? 0 : s.Status.Docks
            })
            .GroupBy(_ => 1)
            .Select(g => new NetworkSummary(g.Count(), g.Count(s => s.Operational),
                g.Sum(s => s.Operational ? s.Bikes : 0), g.Sum(s => s.Operational ? s.Docks : 0),
                g.Count(s => s.Operational && s.Bikes == 0), g.Count(s => s.Operational && s.Docks == 0),
                g.Count(s => s.Stale)))
            .SingleOrDefaultAsync(ct);
        return result ?? new(0, 0, 0, 0, 0, 0, 0);
    }

    public async Task<IReadOnlyList<StationHistoryPoint>?> GetHistoryAsync(string id, DateTimeOffset from,
        DateTimeOffset to, int intervalMinutes, CancellationToken ct)
    {
        if (!await db.Stations.AsNoTracking().AnyAsync(s => s.Id == id, ct))
            return null;

        // Only observed samples are grouped; daily bins align to midnight in Bahia (UTC-3).
        return await db.Database.SqlQuery<StationHistoryPoint>($"""
            SELECT date_bin(make_interval(mins => {intervalMinutes}), "ReportedAt", TIMESTAMPTZ '1970-01-01 03:00:00+00') AS "BucketStart",
                   AVG("Bikes")::double precision AS "AverageBikes",
                   AVG("Docks")::double precision AS "AverageDocks",
                   COUNT(*)::integer AS "Samples",
                   MIN("Bikes") AS "MinBikes", MAX("Bikes") AS "MaxBikes",
                   MIN("Docks") AS "MinDocks", MAX("Docks") AS "MaxDocks",
                   COUNT(*) FILTER (WHERE "Bikes" = 0)::integer AS "EmptySamples",
                   COUNT(*) FILTER (WHERE "Docks" = 0)::integer AS "FullSamples"
            FROM bike_station_snapshots
            WHERE "StationId" = {id} AND "ReportedAt" >= {from} AND "ReportedAt" < {to}
            GROUP BY 1
            ORDER BY 1
            """).ToListAsync(ct);
    }

    public async Task<IReadOnlyList<HeatmapPoint>> GetHeatmapHistoryAsync(DateTimeOffset from, DateTimeOffset to, CancellationToken ct)
    {
        // One hourly aggregate for the whole network; disabled services are not valid availability samples.
        return await db.Database.SqlQuery<HeatmapPoint>($"""
            SELECT s."Id" AS "StationId", ST_Y(s."Location") AS "Latitude", ST_X(s."Location") AS "Longitude",
                   AVG(o."Bikes") FILTER (WHERE o."IsRenting")::double precision AS "AverageBikes",
                   AVG(o."Docks") FILTER (WHERE o."IsReturning")::double precision AS "AverageDocks",
                   COUNT(*) FILTER (WHERE o."IsRenting")::integer AS "BikeSamples",
                   COUNT(*) FILTER (WHERE o."IsReturning")::integer AS "DockSamples"
            FROM bike_station_snapshots o
            JOIN bike_stations s ON s."Id" = o."StationId"
            WHERE o."ReportedAt" >= {from} AND o."ReportedAt" < {to}
              AND o."IsInstalled" AND (o."IsRenting" OR o."IsReturning")
            GROUP BY s."Id", s."Location"
            ORDER BY s."Id"
            """).ToListAsync(ct);
    }

    public Task<DateTimeOffset?> GetNextCollectionAtAsync(CancellationToken ct) =>
        db.FeedStates.AsNoTracking().Where(s => s.Id == FeedId)
            .Select(s => s.NextCollectionAt).SingleOrDefaultAsync(ct);

    public async Task<FeedState> GetFeedStateAsync(CancellationToken ct)
    {
        var state = await db.FeedStates.AsNoTracking().SingleOrDefaultAsync(s => s.Id == FeedId, ct);
        return state is null ? new(null, null, null, false) :
            new(state.LastSuccessAt, state.LastFeedUpdatedAt, state.LastAttemptAt, state.LastAttemptSucceeded);
    }
}
