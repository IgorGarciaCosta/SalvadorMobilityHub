namespace Mobility.Domain.Bikes;

public sealed record StationDefinition(string Id, string Name, string? Address, double Latitude,
    double Longitude, int Capacity);

public sealed record StationObservation(string StationId, int Bikes, int Docks,
    bool IsInstalled, bool IsRenting, bool IsReturning, DateTimeOffset ReportedAt);

public sealed record BikeFeed(IReadOnlyList<StationDefinition> Stations,
    IReadOnlyList<StationObservation> Observations, DateTimeOffset UpdatedAt, int TtlSeconds);
