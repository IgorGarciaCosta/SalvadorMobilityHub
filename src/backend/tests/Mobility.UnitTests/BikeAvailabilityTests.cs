using Mobility.Domain.Bikes;
using Xunit;

namespace Mobility.UnitTests;

public class BikeAvailabilityTests
{
    [Theory]
    [InlineData(5, 5, true, true, true, Availability.Available)]
    [InlineData(0, 5, true, true, true, Availability.Empty)]
    [InlineData(5, 0, true, true, true, Availability.Full)]
    [InlineData(1, 5, true, true, true, Availability.Limited)]
    [InlineData(5, 2, true, true, true, Availability.Limited)]
    [InlineData(5, 5, false, true, true, Availability.Unavailable)]
    [InlineData(5, 5, true, false, true, Availability.Unavailable)]
    [InlineData(5, 5, true, true, false, Availability.Unavailable)]
    public void ClassifiesAvailability(int bikes, int docks, bool installed, bool renting, bool returning, Availability expected)
    {
        var status = new StationObservation("1", bikes, docks, installed, renting, returning, DateTimeOffset.UtcNow);
        Assert.Equal(expected, StationAvailability.Classify(status));
    }

    [Fact]
    public void MissingObservationIsUnknown() => Assert.Equal(Availability.Unknown, StationAvailability.Classify(null));
}
