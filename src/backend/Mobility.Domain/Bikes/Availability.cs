namespace Mobility.Domain.Bikes;

public enum Availability
{
    Unknown, Unavailable, Empty, Full, Limited, Available
}

public static class StationAvailability
{
    public static Availability Classify(StationObservation? status)
    {
        if (status is null) return Availability.Unknown;
        if (!status.IsInstalled || !status.IsRenting || !status.IsReturning)
            return Availability.Unavailable;
        if (status.Bikes == 0) return Availability.Empty;
        if (status.Docks == 0) return Availability.Full;
        return status.Bikes <= 2 || status.Docks <= 2 ? Availability.Limited : Availability.Available;
    }
}
