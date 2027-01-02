import type { HeatmapHistory } from "./heatmap";
import type { Availability, BikeNetwork, Station, StationHistory, StationHistoryPoint } from "./types";

const availabilityValues = {
  Unknown: true,
  Unavailable: true,
  Empty: true,
  Full: true,
  Limited: true,
  Available: true,
} satisfies Record<Availability, true>;

function invalid(): never {
  throw new Error("Resposta inválida da API.");
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return invalid();
  return value as Record<string, unknown>;
}

function string(value: unknown): string {
  return typeof value === "string" ? value : invalid();
}

function boolean(value: unknown): boolean {
  return typeof value === "boolean" ? value : invalid();
}

function number(value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max)
    return invalid();
  return value;
}

function count(value: unknown): number {
  const result = number(value, 0);
  return Number.isSafeInteger(result) ? result : invalid();
}

function date(value: unknown): string {
  const result = string(value);
  if (!/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(result) || !Number.isFinite(Date.parse(result)))
    return invalid();
  return result;
}

function optional<T>(value: unknown, parse: (value: unknown) => T): T | null {
  return value === null ? null : parse(value);
}

function availability(value: unknown): Availability {
  if (typeof value !== "string" || !Object.hasOwn(availabilityValues, value)) return invalid();
  return value as Availability;
}

function parseStation(value: unknown): Station {
  const item = record(value);
  return {
    id: string(item.id),
    name: string(item.name),
    address: optional(item.address, string),
    latitude: number(item.latitude, -90, 90),
    longitude: number(item.longitude, -180, 180),
    capacity: count(item.capacity),
    bikes: optional(item.bikes, count),
    docks: optional(item.docks, count),
    isInstalled: optional(item.isInstalled, boolean),
    isRenting: optional(item.isRenting, boolean),
    isReturning: optional(item.isReturning, boolean),
    reportedAt: optional(item.reportedAt, date),
    availability: availability(item.availability),
    isStale: boolean(item.isStale),
  };
}

// Decode the full response before it reaches UI state. Generated return types
// catch missing fields at build time; runtime checks reject invalid wire data.
export function parseNetwork(value: unknown): BikeNetwork {
  const network = record(value);
  const summary = record(network.summary);
  const source = record(network.source);
  if (!Array.isArray(network.stations)) return invalid();
  return {
    stations: network.stations.map(parseStation),
    summary: {
      stations: count(summary.stations),
      operationalStations: count(summary.operationalStations),
      bikes: count(summary.bikes),
      docks: count(summary.docks),
      empty: count(summary.empty),
      full: count(summary.full),
      staleStations: count(summary.staleStations),
    },
    source: {
      lastSuccessAt: optional(source.lastSuccessAt, date),
      lastFeedUpdatedAt: optional(source.lastFeedUpdatedAt, date),
      lastAttemptAt: optional(source.lastAttemptAt, date),
      lastAttemptSucceeded: boolean(source.lastAttemptSucceeded),
    },
    isStale: boolean(network.isStale),
    generatedAt: date(network.generatedAt),
  };
}

export function parseHeatmapHistory(value: unknown): HeatmapHistory {
  const data = record(value);
  if (!Array.isArray(data.stations)) return invalid();
  const from = date(data.from), to = date(data.to);
  if (Date.parse(to) - Date.parse(from) !== 60 * 60_000) return invalid();
  const ids = new Set<string>();
  return { from, to, stations: data.stations.map(raw => {
    const point = record(raw);
    const stationId = string(point.stationId);
    const averageBikes = optional(point.averageBikes, value => number(value, 0));
    const averageDocks = optional(point.averageDocks, value => number(value, 0));
    const bikeSamples = count(point.bikeSamples), dockSamples = count(point.dockSamples);
    if (ids.has(stationId) || (averageBikes === null) !== (bikeSamples === 0) ||
      (averageDocks === null) !== (dockSamples === 0) || bikeSamples + dockSamples === 0) return invalid();
    ids.add(stationId);
    return { stationId, latitude: number(point.latitude, -90, 90), longitude: number(point.longitude, -180, 180),
      averageBikes, averageDocks, bikeSamples, dockSamples };
  }) };
}

function parseHistoryPoint(value: unknown): StationHistoryPoint {
  const item = record(value);
  const point = {
    bucketStart: date(item.bucketStart),
    averageBikes: number(item.averageBikes, 0),
    averageDocks: number(item.averageDocks, 0),
    samples: count(item.samples),
    minBikes: count(item.minBikes),
    maxBikes: count(item.maxBikes),
    minDocks: count(item.minDocks),
    maxDocks: count(item.maxDocks),
    emptySamples: count(item.emptySamples),
    fullSamples: count(item.fullSamples),
  };
  if (!point.samples || point.emptySamples > point.samples || point.fullSamples > point.samples ||
    point.minBikes > point.averageBikes || point.averageBikes > point.maxBikes ||
    point.minDocks > point.averageDocks || point.averageDocks > point.maxDocks)
    return invalid();
  return point;
}

export function parseStationHistory(value: unknown): StationHistory {
  const data = record(value);
  if (!Array.isArray(data.points)) return invalid();
  const result = {
    stationId: string(data.stationId), from: date(data.from), to: date(data.to),
    intervalMinutes: count(data.intervalMinutes), expectedBuckets: count(data.expectedBuckets),
    observedBuckets: count(data.observedBuckets), totalSamples: count(data.totalSamples),
    points: data.points.map(parseHistoryPoint),
  };
  if (![15, 60, 1440].includes(result.intervalMinutes) ||
    !result.expectedBuckets || result.expectedBuckets > 2048 ||
    result.observedBuckets !== result.points.length ||
    result.observedBuckets > result.expectedBuckets ||
    result.totalSamples !== result.points.reduce((sum, point) => sum + point.samples, 0))
    return invalid();
  const start = Date.parse(result.from);
  const end = Date.parse(result.to);
  const interval = result.intervalMinutes * 60_000;
  const origin = 3 * 60 * 60_000;
  const firstBucket = origin + Math.floor((start - origin) / interval) * interval;
  if (start >= end || result.expectedBuckets !== Math.ceil((end - firstBucket) / interval))
    return invalid();
  const seen = new Set<number>();
  for (const point of result.points) {
    const bucket = Date.parse(point.bucketStart);
    if (seen.has(bucket) || bucket < firstBucket || bucket >= end || (bucket - origin) % interval !== 0)
      return invalid();
    seen.add(bucket);
  }
  return result;
}
