import type { Availability, BikeNetwork, Station } from "./types";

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
