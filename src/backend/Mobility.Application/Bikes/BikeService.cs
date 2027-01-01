using Mobility.Domain.Bikes;

namespace Mobility.Application.Bikes;

public sealed class BikeService(IBikeStore store, TimeProvider clock)
{
    public static readonly TimeSpan Freshness = TimeSpan.FromMinutes(5);

    public async Task<BikeNetworkResponse> GetNetworkAsync(CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        var data = await store.ListAsync(cancellationToken);
        var state = await store.GetFeedStateAsync(cancellationToken);
        var feedStale = state.LastFeedUpdatedAt is null ||
            now - state.LastFeedUpdatedAt.Value > Freshness ||
            state.LastSuccessAt is null || now - state.LastSuccessAt.Value > Freshness;
        var stations = data.Select(x => ToResponse(x, now, feedStale))
            .OrderBy(x => x.Name, StringComparer.InvariantCultureIgnoreCase).ToArray();
        var operational = stations.Where(x => !x.IsStale &&
            x.IsInstalled == true && x.IsRenting == true && x.IsReturning == true).ToArray();
        var summary = new NetworkSummary(stations.Length, operational.Length,
            operational.Sum(x => x.Bikes ?? 0), operational.Sum(x => x.Docks ?? 0),
            operational.Count(x => x.Bikes == 0), operational.Count(x => x.Docks == 0),
            stations.Count(x => x.IsStale));
        return new(stations, summary, state, feedStale || !state.LastAttemptSucceeded, now);
    }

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
