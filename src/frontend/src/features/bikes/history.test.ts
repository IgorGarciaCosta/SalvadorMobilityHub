import { describe, expect, it } from "vitest";
import { historyRange, historySlots, historySummary } from "./history";
import { parseStationHistory } from "./contract";
import type { StationHistory, StationHistoryPoint } from "./types";

const point = (bucketStart: string, changes: Partial<StationHistoryPoint> = {}): StationHistoryPoint => ({
  bucketStart, samples: 2, averageBikes: 2, averageDocks: 8,
  minBikes: 0, maxBikes: 4, minDocks: 6, maxDocks: 10,
  emptySamples: 1, fullSamples: 0, ...changes,
});

const history: StationHistory = {
  stationId: "1",
  from: "2027-01-01T10:00:00Z", to: "2027-01-01T13:30:00Z", intervalMinutes: 60,
  expectedBuckets: 4, observedBuckets: 2, totalSamples: 3,
  points: [
    point("2027-01-01T12:00:00Z", {
      samples: 1, averageBikes: 8, averageDocks: 2, minBikes: 8, maxBikes: 8,
      minDocks: 2, maxDocks: 2, emptySamples: 0,
    }),
    point("2027-01-01T10:00:00Z"),
  ],
};

describe("station historical observations", () => {
  it("includes the current partial hour and aligns daily bins to midnight Bahia", () => {
    const now = Date.parse("2027-01-01T12:34:00Z");
    expect(historyRange("24h", now)).toEqual({
      from: "2026-12-31T13:00:00.000Z", to: "2027-01-01T12:34:00.000Z", intervalMinutes: 60,
    });
    expect(historyRange("7d", now).from).toBe("2026-12-25T13:00:00.000Z");
    expect(historyRange("30d", now).from).toBe("2026-12-03T03:00:00.000Z");
    expect(historyRange("24h", Date.parse("2027-01-01T12:00:00Z")).from).toBe("2026-12-31T12:00:00.000Z");
  });

  it("builds null gaps without interpolating", () => {
    expect(historySlots(history).map(row => row.bikes)).toEqual([2, null, 8, null]);
    expect(historySlots(history).map(row => row.samples)).toEqual([2, 0, 1, 0]);
  });

  it("computes weighted averages, observed peaks and coverage", () => {
    expect(historySummary(history)).toEqual({
      averageBikes: 4, averageDocks: 6, minBikes: 0, maxBikes: 8,
      bikePeakAt: "2027-01-01T12:00:00Z",
      minDocks: 2, maxDocks: 10, dockPeakAt: "2027-01-01T10:00:00Z",
      emptySamples: 1, fullSamples: 0, coverage: 0.5,
    });
  });

  it("chooses the earliest tied peak and returns no averages for empty history", () => {
    const tied = { ...history, points: [point("2027-01-01T12:00:00Z"), point("2027-01-01T10:00:00Z")], totalSamples: 4 };
    expect(historySummary(tied).bikePeakAt).toBe("2027-01-01T10:00:00Z");
    const empty = { ...history, points: [], observedBuckets: 0, totalSamples: 0 };
    expect(historySummary(empty).averageBikes).toBeNull();
    expect(historySlots(empty).every(row => row.bikes === null)).toBe(true);
  });

  it("validates bounds, totals, point fields and duplicate buckets", () => {
    expect(parseStationHistory(history)).toEqual(history);
    expect(() => parseStationHistory({ ...history, totalSamples: 4 })).toThrow();
    expect(() => parseStationHistory({ ...history, expectedBuckets: 5 })).toThrow();
    expect(() => parseStationHistory({ ...history, points: [point("2027-01-01T10:00:00Z", { samples: 1 }), point("2027-01-01T10:00:00Z")] })).toThrow();
    expect(() => parseStationHistory({ ...history, points: [{ ...history.points[0], maxBikes: -1 }, history.points[1]] })).toThrow();
  });
});
