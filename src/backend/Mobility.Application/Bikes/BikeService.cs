using Mobility.Domain.Bikes;

namespace Mobility.Application.Bikes;

public sealed class BikeService(IBikeStore store, TimeProvider clock)
{
    public static readonly TimeSpan Freshness = TimeSpan.FromMinutes(5);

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
        return await store.GetSummaryAsync(now - Freshness, IsFeedStale(state, now), ct);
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
        return points is null ? null : new(id, from, to, intervalMinutes, points);
    }

    public static bool IsValidHistoryRange(DateTimeOffset from, DateTimeOffset to, int intervalMinutes) =>
        intervalMinutes is 15 or 60 or 1440 && from < to &&
        to - from <= TimeSpan.FromDays(90) &&
        Math.Ceiling((to - from).TotalMinutes / intervalMinutes) + 1 <= 2048;

    private static bool IsFeedStale(FeedState state, DateTimeOffset now) =>
        state.LastFeedUpdatedAt is null || now - state.LastFeedUpdatedAt.Value > Freshness ||
        state.LastSuccessAt is null || now - state.LastSuccessAt.Value > Freshness;

    private static StationResponse[] ToResponses(IReadOnlyList<StationView> data, DateTimeOffset now, bool feedStale) =>
        data.Select(x => ToResponse(x, now, feedStale))
            .OrderBy(x => x.Name, StringComparer.InvariantCultureIgnoreCase).ToArray();

    private static StationResponse ToResponse(StationView view, DateTimeOffset now, bool feedStale)
    {
        var s = view.Definition;
        var o = view.Observation;
        var stale = feedStale || o is null || now - o.ReportedAt > Freshness;
        return new(s.Id, s.Name, s.Address, s.Latitude, s.Longitude, s.Capacity,
            o?.Bikes, o?.Docks, o?.IsInstalled, o?.IsRenting, o?.IsReturning,
            o?.ReportedAt, StationAvailability.Classify(o), stale);
    }
}
