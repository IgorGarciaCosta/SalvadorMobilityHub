import { describe, expect, it } from "vitest";
import { distanceMeters, formatDistance, rankByDistance } from "./proximity";
import { filterStations } from "./availability";
import type { Station } from "./types";

const location = { latitude: -12.98, longitude: -38.5 };
const station: Station = {
  id: "1", name: "Near station", address: null,
  ...location,
  capacity: 12, bikes: 4, docks: 8,
  isInstalled: true, isRenting: true, isReturning: true,
  reportedAt: "2027-01-01T12:00:00Z", availability: "Available", isStale: false,
};

describe("station proximity", () => {
  it("returns zero distance at the same coordinates", () => {
    expect(distanceMeters(location, location)).toBe(0);
  });

  it("calculates distance in meters", () => {
    expect(distanceMeters(location, { ...location, latitude: -12.97 }))
      .toBeCloseTo(1111.95, 1);
  });

  it("ranks from closest to farthest without changing source order", () => {
    const stations = [{ ...station, id: "2", latitude: -12.9 }, station];
    const ranked = rankByDistance(stations, location);
    expect(ranked.stations.map((s) => s.id)).toEqual(["1", "2"]);
    expect(stations.map((s) => s.id)).toEqual(["2", "1"]);
    expect(ranked.distances.get("1")).toBe(0);
  });

  it("finds the nearest station eligible to rent or return", () => {
    const stations = [
      { ...station, bikes: 0 },
      { ...station, id: "2", latitude: -12.97, docks: 0 },
      { ...station, id: "3", latitude: -12.979, isStale: true },
    ];
    expect(rankByDistance(filterStations(stations, "", "rent"), location).stations[0].id).toBe("3");
    expect(rankByDistance(filterStations(stations, "", "return"), location).stations[0].id).toBe("1");
  });

  it("formats short and long distances for the Brazilian locale", () => {
    expect(formatDistance(123.4)).toBe("123 m");
    expect(formatDistance(1250)).toBe("1,3 km");
  });
});