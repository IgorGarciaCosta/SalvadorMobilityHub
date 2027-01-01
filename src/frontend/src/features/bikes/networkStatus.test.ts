import { describe, expect, it } from "vitest";
import { lastKnownSummary, networkStatus } from "./networkStatus";
import type { BikeNetwork, Station } from "./types";

const now = Date.parse("2027-01-01T12:00:00Z");
const at = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
const station: Station = {
  id: "1", name: "Barra", address: null, latitude: -13, longitude: -38,
  capacity: 10, bikes: 4, docks: 6, isInstalled: true, isRenting: true,
  isReturning: true, reportedAt: at(7), availability: "Available", isStale: true,
};

const network = (minutes: number): BikeNetwork => ({
  stations: [station],
  summary: { stations: 1, operationalStations: 0, bikes: 0, docks: 0, empty: 0, full: 0, staleStations: 1 },
  source: { lastSuccessAt: at(minutes), lastFeedUpdatedAt: at(minutes), lastAttemptAt: at(minutes), lastAttemptSucceeded: true },
  isStale: minutes > 5,
  generatedAt: at(0),
});

describe("collection freshness and last-known summary", () => {
  it("distinguishes fresh, periodic, overdue, failure and waiting", () => {
    expect(networkStatus(network(2), false, now)).toBe("fresh");
    expect(networkStatus(network(8), false, now)).toBe("periodic");
    expect(networkStatus(network(25), false, now, 15)).toBe("overdue");
    expect(networkStatus(network(25), false, now, 60)).toBe("periodic");
    expect(networkStatus(network(2), true, now)).toBe("failed");
    expect(networkStatus(undefined, false, now)).toBe("waiting");
    const failed = network(2);
    failed.source.lastAttemptSucceeded = false;
    expect(networkStatus(failed, false, now)).toBe("failed");
  });
  it("includes stale observations but excludes unknown ones from coverage", () => {
    const result = lastKnownSummary([station, { ...station, id: "2", bikes: null, docks: null, reportedAt: null }]);
    expect(result).toEqual({ known: 1, operational: 1, bikes: 4, docks: 6, empty: 0 });
  });
});
