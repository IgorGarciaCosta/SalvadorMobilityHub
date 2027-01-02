import { describe, expect, it } from "vitest";
import { completedHours, heatmapData, liveHeatmapPoints, historicalHeatmapPoints } from "./heatmap";
import { parseHeatmapHistory } from "./contract";
import type { Station } from "./types";

const station: Station = {
  id: "1", name: "Barra", address: null, latitude: -13, longitude: -38.5,
  capacity: 10, bikes: 4, docks: 6, isInstalled: true,
  isRenting: true, isReturning: true, isStale: false,
  availability: "Available", reportedAt: "2027-01-01T10:00:00Z",
};
describe("availability heatmap", () => {
  it("uses actual counts and excludes stale/unavailable data while preserving zero", () => {
    const stations = [station, { ...station, id: "2", bikes: 0 },
      { ...station, id: "3", isStale: true }, { ...station, id: "4", isRenting: false }];
    const bikes = heatmapData(liveHeatmapPoints(stations, "bikes"));
    expect(bikes.observed).toBe(2);
    expect(bikes.positive).toBe(1);
    expect(bikes.data.features[0].geometry.coordinates).toEqual([-38.5, -13]);
    expect(bikes.data.features[0].properties?.weight).toBe(0.2);
    expect(heatmapData(liveHeatmapPoints(stations, "docks")).observed).toBe(3);
  });

  it("uses only completed hours and excludes missing historical service readings", () => {
    expect(completedHours(Date.parse("2027-01-01T10:42:00Z"))).toHaveLength(24);
    expect(completedHours(Date.parse("2027-01-01T10:42:00Z"))[0]).toBe("2027-01-01T09:00:00.000Z");
    const result = parseHeatmapHistory({ from: "2027-01-01T09:00:00Z", to: "2027-01-01T10:00:00Z",
      stations: [{ stationId: "1", latitude: -13, longitude: -38.5, averageBikes: null,
        averageDocks: 4.5, bikeSamples: 0, dockSamples: 2 }] });
    expect(heatmapData(historicalHeatmapPoints(result.stations, "bikes")).observed).toBe(0);
    expect(heatmapData(historicalHeatmapPoints(result.stations, "docks")).data.features[0].properties?.weight).toBe(0.225);
    expect(() => parseHeatmapHistory({ ...result, stations: [{ ...result.stations[0], bikeSamples: 1 }] })).toThrow();
  });
});
