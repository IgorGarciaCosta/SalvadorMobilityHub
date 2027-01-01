using System.Text.Json;
using Mobility.Infrastructure.Providers;
using Xunit;

namespace Mobility.UnitTests;

public class GbfsParserTests
{
    private const string Information = """
    {"version":"3.0","ttl":10,"last_updated":"2026-12-31T21:00:00Z","data":{"stations":[
      {"station_id":"1","name":[{"text":"Park","language":"en"},{"text":"Parque Costa Azul","language":"pt"}],"lat":-12.997972,"lon":-38.448405,"capacity":11},
      {"station_id":"2","name":[{"text":"Porto da Barra","language":"pt"}],"lat":-13.003,"lon":-38.532,"capacity":20}
    ]}}
    """;
    private const string Status = """
    {"version":"3.0","ttl":15,"last_updated":"2026-12-31T21:00:00Z","data":{"stations":[
      {"station_id":"1","num_vehicles_available":4,"num_docks_available":7,"is_installed":true,"is_renting":true,"is_returning":true,"last_reported":"2026-12-31T21:00:00Z"}
    ]}}
    """;

    [Fact]
    public void ParsesLocalizedNamesAndMissingObservationsWithoutInventingCounts()
    {
        var feed = GbfsFeedParser.Parse(Information, Status);
        Assert.Equal(2, feed.Stations.Count);
        Assert.Equal("Parque Costa Azul", feed.Stations[0].Name);
        Assert.Equal(-38.448405, feed.Stations[0].Longitude);
        Assert.Single(feed.Observations);
        Assert.Equal(4, feed.Observations[0].Bikes);
        Assert.Equal(7, feed.Observations[0].Docks);
        Assert.Equal(15, feed.TtlSeconds);
    }

    [Fact]
    public void RejectsInvalidCoordinates() => Assert.Throws<JsonException>(() =>
        GbfsFeedParser.Parse(Information.Replace("-12.997972", "100"), Status));

    [Fact]
    public void RejectsNegativeCounts() => Assert.Throws<JsonException>(() =>
        GbfsFeedParser.Parse(Information, Status.Replace("\"num_vehicles_available\":4", "\"num_vehicles_available\":-1")));

    [Fact]
    public void RejectsMissingRequiredField() => Assert.Throws<JsonException>(() =>
        GbfsFeedParser.Parse(Information, Status.Replace("\"is_renting\":true,", "")));

    [Fact]
    public void RejectsDuplicateStationIds() => Assert.Throws<JsonException>(() =>
        GbfsFeedParser.Parse(Information.Replace("\"station_id\":\"2\"", "\"station_id\":\"1\""), Status));
}
