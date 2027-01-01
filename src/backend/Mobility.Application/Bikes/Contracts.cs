using Mobility.Domain.Bikes;

namespace Mobility.Application.Bikes;

public sealed record StationView(StationDefinition Definition, StationObservation? Observation);
public sealed record FeedState(DateTimeOffset? LastSuccessAt, DateTimeOffset? LastFeedUpdatedAt,
    DateTimeOffset? LastAttemptAt, bool LastAttemptSucceeded);
public sealed record StationResponse(string Id, string Name, string? Address, double Latitude,
    double Longitude, int Capacity, int? Bikes, int? Docks, bool? IsInstalled, bool? IsRenting,
    bool? IsReturning, DateTimeOffset? ReportedAt, Availability Availability, bool IsStale);
public sealed record NetworkSummary(int Stations, int OperationalStations, int Bikes,
    int Docks, int Empty, int Full, int StaleStations);
public sealed record BikeNetworkResponse(IReadOnlyList<StationResponse> Stations, NetworkSummary Summary,
    FeedState Source, bool IsStale, DateTimeOffset GeneratedAt);

public interface IBikeFeedProvider
{
    Task<BikeFeed> FetchAsync(CancellationToken cancellationToken);
}
public interface IBikeStore
{
    Task SaveAsync(BikeFeed feed, DateTimeOffset collectedAt, CancellationToken cancellationToken);
    Task RecordFailureAsync(DateTimeOffset attemptedAt, CancellationToken cancellationToken);
    Task<IReadOnlyList<StationView>> ListAsync(CancellationToken cancellationToken);
    Task<FeedState> GetFeedStateAsync(CancellationToken cancellationToken);
}
