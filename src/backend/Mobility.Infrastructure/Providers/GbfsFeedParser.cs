using System.Text.Json;
using System.Text.Json.Serialization;
using Mobility.Domain.Bikes;

namespace Mobility.Infrastructure.Providers;

public static class GbfsFeedParser
{
    public static BikeFeed Parse(string stationInformation, string stationStatus)
    {
        var info = JsonSerializer.Deserialize<Envelope<Information>>(stationInformation)
            ?? throw new JsonException("Missing station information.");
        var status = JsonSerializer.Deserialize<Envelope<Status>>(stationStatus)
            ?? throw new JsonException("Missing station status.");
        if (info.Version != "3.0" || status.Version != "3.0")
            throw new JsonException("Unsupported GBFS version.");
        if (info.Data.Stations.Length == 0 || status.Data.Stations.Length == 0)
            throw new JsonException("Empty GBFS feed; keeping the previous dataset.");

        var stations = info.Data.Stations.Select(s =>
        {
            var name = s.Name.FirstOrDefault(n => n.Language.StartsWith("pt", StringComparison.OrdinalIgnoreCase))?.Text
                ?? s.Name.FirstOrDefault()?.Text;
            if (string.IsNullOrWhiteSpace(s.Id) || string.IsNullOrWhiteSpace(name) ||
                !double.IsFinite(s.Latitude) || s.Latitude is < -90 or > 90 ||
                !double.IsFinite(s.Longitude) || s.Longitude is < -180 or > 180 || s.Capacity < 0)
                throw new JsonException("Invalid station metadata.");
            return new StationDefinition(s.Id, name, s.Address, s.Latitude, s.Longitude, s.Capacity);
        }).ToArray();
        if (stations.Select(s => s.Id).Distinct().Count() != stations.Length)
            throw new JsonException("Duplicate station ID.");

        var known = stations.Select(s => s.Id).ToHashSet();
        var observations = status.Data.Stations.Where(s => known.Contains(s.Id)).Select(s =>
        {
            if (s.Bikes < 0 || s.Docks < 0 || s.ReportedAt == default)
                throw new JsonException("Invalid station observation.");
            return new StationObservation(s.Id, s.Bikes, s.Docks, s.Installed, s.Renting,
                s.Returning, s.ReportedAt.ToUniversalTime());
        }).ToArray();
        if (observations.Length == 0 || observations.Select(s => s.StationId).Distinct().Count() != observations.Length)
            throw new JsonException("Missing or duplicate station observations.");
        return new(stations, observations, status.LastUpdated.ToUniversalTime(),
            Math.Max(info.Ttl, status.Ttl));
    }

    private sealed record Envelope<T>(
        [property: JsonPropertyName("version"), JsonRequired] string Version,
        [property: JsonPropertyName("last_updated"), JsonRequired] DateTimeOffset LastUpdated,
        [property: JsonPropertyName("ttl"), JsonRequired] int Ttl,
        [property: JsonPropertyName("data"), JsonRequired] T Data);
    private sealed record Information([property: JsonPropertyName("stations"), JsonRequired] InfoStation[] Stations);
    private sealed record Status([property: JsonPropertyName("stations"), JsonRequired] StatusStation[] Stations);
    private sealed record LocalizedName([property: JsonPropertyName("text"), JsonRequired] string Text,
        [property: JsonPropertyName("language"), JsonRequired] string Language);
    private sealed record InfoStation(
        [property: JsonPropertyName("station_id"), JsonRequired] string Id,
        [property: JsonPropertyName("name"), JsonRequired] LocalizedName[] Name,
        [property: JsonPropertyName("address")] string? Address,
        [property: JsonPropertyName("lat"), JsonRequired] double Latitude,
        [property: JsonPropertyName("lon"), JsonRequired] double Longitude,
        [property: JsonPropertyName("capacity"), JsonRequired] int Capacity);
    private sealed record StatusStation(
        [property: JsonPropertyName("station_id"), JsonRequired] string Id,
        [property: JsonPropertyName("num_vehicles_available"), JsonRequired] int Bikes,
        [property: JsonPropertyName("num_docks_available"), JsonRequired] int Docks,
        [property: JsonPropertyName("is_installed"), JsonRequired] bool Installed,
        [property: JsonPropertyName("is_renting"), JsonRequired] bool Renting,
        [property: JsonPropertyName("is_returning"), JsonRequired] bool Returning,
        [property: JsonPropertyName("last_reported"), JsonRequired] DateTimeOffset ReportedAt);
}
