using NetTopologySuite.Geometries;

namespace Mobility.Infrastructure.Persistence;

public sealed class BikeStation
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public string? Address { get; set; }
    public Point Location { get; set; } = null!;
    public int Capacity { get; set; }
    public bool IsListed { get; set; }
    public BikeStationStatus? Status { get; set; }
}

// The latest observation supports quick reads; the snapshot table retains immutable history.
public sealed class BikeStationStatus
{
    public string StationId { get; set; } = "";
    public int Bikes { get; set; }
    public int Docks { get; set; }
    public bool IsInstalled { get; set; }
    public bool IsRenting { get; set; }
    public bool IsReturning { get; set; }
    public DateTimeOffset ReportedAt { get; set; }
}

public sealed class BikeStationSnapshot
{
    public string StationId { get; set; } = "";
    public DateTimeOffset ReportedAt { get; set; }
    public DateTimeOffset CollectedAt { get; set; }
    public int Bikes { get; set; }
    public int Docks { get; set; }
    public bool IsInstalled { get; set; }
    public bool IsRenting { get; set; }
    public bool IsReturning { get; set; }
}

public sealed class BikeFeedState
{
    public string Id { get; set; } = "bike-salvador";
    public DateTimeOffset? LastSuccessAt { get; set; }
    public DateTimeOffset? LastFeedUpdatedAt { get; set; }
    public DateTimeOffset? LastAttemptAt { get; set; }
    public bool LastAttemptSucceeded { get; set; }
    public DateTimeOffset? NextCollectionAt { get; set; }
}
