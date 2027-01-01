import { describe, expect, it } from "vitest";
import { parseNetwork } from "./contract";
import type { BikeNetwork } from "./types";

const generatedAt = "2027-01-01T12:00:00Z";

const sample: BikeNetwork = {
  stations: [{
    id: "1", name: "Barra", address: null, latitude: -13, longitude: -38,
    capacity: 12, bikes: 6, docks: 6, isInstalled: true, isRenting: true,
    isReturning: true, reportedAt: generatedAt, availability: "Available", isStale: false,
  }],
  summary: { stations: 1, operationalStations: 1, bikes: 6, docks: 6, empty: 0, full: 0, staleStations: 0 },
  source: { lastSuccessAt: generatedAt, lastFeedUpdatedAt: generatedAt, lastAttemptAt: generatedAt, lastAttemptSucceeded: true },
  isStale: false,
  generatedAt,
};

describe("network contract", () => {
  it("accepts a valid entire payload including nullable fields", () => {
    expect(parseNetwork(sample)).toEqual(sample);
  });
  it("rejects invalid nested values", () => {
    for (const changes of [
      { availability: "Broken" }, { latitude: 100 }, { bikes: "6" },
      { reportedAt: "tomorrow" }, { isInstalled: 1 }, { capacity: -1 },
    ]) {
      expect(() => parseNetwork({ ...sample, stations: [{ ...sample.stations[0], ...changes }] })).toThrow();
    }
  });
  it("rejects missing required values and malformed summaries", () => {
    expect(() => parseNetwork({ ...sample, generatedAt: undefined })).toThrow();
    expect(() => parseNetwork({ ...sample, summary: { ...sample.summary, bikes: -1 } })).toThrow();
    expect(() => parseNetwork({ ...sample, source: { ...sample.source, lastSuccessAt: "not a date" } })).toThrow();
  });
  it("accepts an observation not yet collected", () => {
    const station = { ...sample.stations[0], bikes: null, docks: null, reportedAt: null };
    expect(parseNetwork({ ...sample, stations: [station] }).stations).toEqual([station]);
  });
});
