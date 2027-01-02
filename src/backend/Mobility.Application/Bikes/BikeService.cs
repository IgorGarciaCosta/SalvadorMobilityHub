using Mobility.Domain.Bikes;

namespace Mobility.Application.Bikes;

public sealed class BikeService(IBikeStore store, TimeProvider clock, int freshnessMinutes = BikeService.DefaultFreshnessMinutes)
{
    public const int DefaultFreshnessMinutes = 5;
    private readonly TimeSpan freshness = TimeSpan.FromMinutes(freshnessMinutes);

    public async Task<BikeNetworkResponse> GetNetworkAsync(CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        var snapshot = await store.GetNetworkSnapshotAsync(cancellationToken);
        var state = snapshot.Source;
        var feedStale = IsFeedStale(state, now);
        var stations = ToResponses(snapshot.Stations, now, feedStale);
        var operational = stations.Where(x => !x.IsStale &&
            x.IsInstalled == true && x.IsRenting == true && x.IsReturning == true).ToArray();
        var summary = new NetworkSummary(stations.Length, operational.Length,
            operational.Sum(x => x.Bikes ?? 0), operational.Sum(x => x.Docks ?? 0),
            operational.Count(x => x.Bikes == 0), operational.Count(x => x.Docks == 0),
            stations.Count(x => x.IsStale));
        return new(stations, summary, state, feedStale || !state.LastAttemptSucceeded, now);
    }

    public async Task<IReadOnlyList<StationResponse>> GetStationsAsync(CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        var state = await store.GetFeedStateAsync(ct);
        return ToResponses(await store.ListAsync(ct), now, IsFeedStale(state, now));
    }

    public async Task<StationResponse?> GetStationAsync(string id, CancellationToken ct)
    {
        var station = await store.GetStationAsync(id, ct);
        if (station is null) return null;
        var now = clock.GetUtcNow();
        var state = await store.GetFeedStateAsync(ct);
        return ToResponse(station, now, IsFeedStale(state, now));
    }

    public async Task<NetworkSummary> GetSummaryAsync(CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        var state = await store.GetFeedStateAsync(ct);
        return await store.GetSummaryAsync(now - freshness, IsFeedStale(state, now), ct);
    }

    public async Task<StationHistoryResponse?> GetHistoryAsync(string id, DateTimeOffset from,
        DateTimeOffset to, int intervalMinutes, CancellationToken ct)
    {
        // Bound scans and response size even when called outside the HTTP endpoint.
        if (!IsValidHistoryRange(from, to, intervalMinutes))
            throw new ArgumentException("Invalid history range or interval.");

        from = from.ToUniversalTime();
        to = to.ToUniversalTime();
        var points = await store.GetHistoryAsync(id, from, to, intervalMinutes, ct);
        return points is null ? null : new(id, from, to, intervalMinutes, points,
            ExpectedBucketCount(from, to, intervalMinutes), points.Count, points.Sum(p => p.Samples));
    }

    public static readonly TimeSpan HeatmapInterval = TimeSpan.FromHours(1);
    public static readonly TimeSpan HeatmapRetention = TimeSpan.FromDays(90);

    public async Task<HeatmapHistoryResponse?> GetHeatmapHistoryAsync(DateTimeOffset hour, CancellationToken ct)
    {
        var from = hour.ToUniversalTime();
        var now = clock.GetUtcNow();
        if (from.UtcTicks % HeatmapInterval.Ticks != 0 || from > now - HeatmapInterval || from < now - HeatmapRetention)
            return null;

        var to = from + HeatmapInterval;
        return new(from, to, await store.GetHeatmapHistoryAsync(from, to, ct));
    }

    public static bool IsValidHistoryRange(DateTimeOffset from, DateTimeOffset to, int intervalMinutes) =>
        intervalMinutes is 15 or 60 or 1440 && from < to &&
        to - from <= TimeSpan.FromDays(90) &&
        ExpectedBucketCount(from, to, intervalMinutes) <= 2048;

    private static int ExpectedBucketCount(DateTimeOffset from, DateTimeOffset to, int intervalMinutes)
    {
        // Daily buckets start at midnight in Bahia (03:00 UTC). The range is [from, to).
        var size = TimeSpan.FromMinutes(intervalMinutes).Ticks;
        var offset = TimeSpan.FromHours(3).Ticks;
        return checked((int)(FloorDivide(to.UtcTicks - offset - 1, size) -
            FloorDivide(from.UtcTicks - offset, size) + 1));
    }

    private static long FloorDivide(long value, long divisor)
    {
        var quotient = Math.DivRem(value, divisor, out var remainder);
        return remainder < 0 ? quotient - 1 : quotient;
    }

    private bool IsFeedStale(FeedState state, DateTimeOffset now) =>
        state.LastFeedUpdatedAt is null || now - state.LastFeedUpdatedAt.Value > freshness ||
        state.LastSuccessAt is null || now - state.LastSuccessAt.Value > freshness;

    private StationResponse[] ToResponses(IReadOnlyList<StationView> data, DateTimeOffset now, bool feedStale) =>
        data.Select(x => ToResponse(x, now, feedStale))
            .OrderBy(x => x.Name, StringComparer.InvariantCultureIgnoreCase).ToArray();

    private StationResponse ToResponse(StationView view, DateTimeOffset now, bool feedStale)
    {
        var s = view.Definition;
        var o = view.Observation;
        var stale = feedStale || o is null || now - o.ReportedAt > freshness;
        return new(s.Id, s.Name, s.Address, s.Latitude, s.Longitude, s.Capacity,
            o?.Bikes, o?.Docks, o?.IsInstalled, o?.IsRenting, o?.IsReturning,
            o?.ReportedAt, StationAvailability.Classify(o), stale);
    }
}
