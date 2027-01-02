using Mobility.Domain.Bikes;

namespace Mobility.Application.Bikes;

public sealed record StationView(StationDefinition Definition, StationObservation? Observation);
public sealed record BikeNetworkSnapshot(IReadOnlyList<StationView> Stations, FeedState Source);
public sealed record FeedState(DateTimeOffset? LastSuccessAt, DateTimeOffset? LastFeedUpdatedAt,
    DateTimeOffset? LastAttemptAt, bool LastAttemptSucceeded);
public sealed record StationResponse(string Id, string Name, string? Address, double Latitude,
    double Longitude, int Capacity, int? Bikes, int? Docks, bool? IsInstalled, bool? IsRenting,
    bool? IsReturning, DateTimeOffset? ReportedAt, Availability Availability, bool IsStale);
public sealed record NetworkSummary(int Stations, int OperationalStations, int Bikes,
    int Docks, int Empty, int Full, int StaleStations);
public sealed record BikeNetworkResponse(IReadOnlyList<StationResponse> Stations, NetworkSummary Summary,
    FeedState Source, bool IsStale, DateTimeOffset GeneratedAt);
public sealed record StationHistoryPoint(DateTimeOffset BucketStart, double AverageBikes, double AverageDocks,
    int Samples, int MinBikes, int MaxBikes, int MinDocks, int MaxDocks, int EmptySamples, int FullSamples);
public sealed record StationHistoryResponse(string StationId, DateTimeOffset From, DateTimeOffset To,
    int IntervalMinutes, IReadOnlyList<StationHistoryPoint> Points, int ExpectedBuckets, int ObservedBuckets, int TotalSamples);

public sealed record HeatmapPoint(string StationId, double Latitude, double Longitude,
    double? AverageBikes, double? AverageDocks, int BikeSamples, int DockSamples);
public sealed record HeatmapHistoryResponse(DateTimeOffset From, DateTimeOffset To,
    IReadOnlyList<HeatmapPoint> Stations);

public interface IBikeFeedProvider : IMobilityFeedProvider<BikeFeed>
{
}

public interface IBikeStore
{
    Task SaveAsync(BikeFeed feed, DateTimeOffset collectedAt, CancellationToken cancellationToken, DateTimeOffset? nextCollectionAt = null);
    Task RecordFailureAsync(DateTimeOffset attemptedAt, CancellationToken cancellationToken, DateTimeOffset? nextCollectionAt = null);
    Task<BikeNetworkSnapshot> GetNetworkSnapshotAsync(CancellationToken cancellationToken);
    Task<IReadOnlyList<StationView>> ListAsync(CancellationToken cancellationToken);
    Task<StationView?> GetStationAsync(string id, CancellationToken cancellationToken);
    Task<NetworkSummary> GetSummaryAsync(DateTimeOffset cutoff, bool feedStale, CancellationToken cancellationToken);
    Task<IReadOnlyList<StationHistoryPoint>?> GetHistoryAsync(string id, DateTimeOffset from,
        DateTimeOffset to, int intervalMinutes, CancellationToken cancellationToken);
    Task<IReadOnlyList<HeatmapPoint>> GetHeatmapHistoryAsync(DateTimeOffset from, DateTimeOffset to, CancellationToken cancellationToken);
    Task<FeedState> GetFeedStateAsync(CancellationToken cancellationToken);
    Task<DateTimeOffset?> GetNextCollectionAtAsync(CancellationToken cancellationToken);
}
