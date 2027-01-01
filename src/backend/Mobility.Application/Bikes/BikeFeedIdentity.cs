namespace Mobility.Application.Bikes;

// Feed identities stay independent from the transport used by the provider.
public sealed record MobilityFeedIdentity(string Id, string Mode);

public static class BikeFeedIdentity
{
    public static readonly MobilityFeedIdentity Salvador = new("bike-salvador", "bike");
}
