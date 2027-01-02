import type { FeatureCollection, Point } from "geojson";
import type { Station } from "./types";
import type { components } from "./generated-api";

export type HeatmapMode = "bikes" | "docks";
export type HeatmapHistory = components["schemas"]["HeatmapHistoryResponse"];
export type HeatmapPoint = components["schemas"]["HeatmapPoint"];

const HOUR_MS = 60 * 60_000;
const HISTORY_HOURS = 24;
const REFERENCE_COUNT = 20;

export function completedHours(now: number): string[] {
  const end = Math.floor(now / HOUR_MS) * HOUR_MS;
  return Array.from({ length: HISTORY_HOURS }, (_, index) =>
    new Date(end - (index + 1) * HOUR_MS).toISOString());
}

const dayAndHour = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Bahia", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
});
const hourOnly = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Bahia", hour: "2-digit", minute: "2-digit",
});

export function hourLabel(hour: string) {
  const start = Date.parse(hour);
  return dayAndHour.format(start) + " – " + hourOnly.format(start + HOUR_MS);
}

type AvailabilityPoint = { id: string; latitude: number; longitude: number; count: number | null };

export function liveHeatmapPoints(stations: Station[], mode: HeatmapMode): AvailabilityPoint[] {
  return stations.map(station => ({
    id: station.id, latitude: station.latitude, longitude: station.longitude,
    count: !station.isStale && station.isInstalled &&
      (mode === "bikes" ? station.isRenting : station.isReturning)
      ? mode === "bikes" ? station.bikes : station.docks : null,
  }));
}

export function historicalHeatmapPoints(stations: HeatmapPoint[], mode: HeatmapMode): AvailabilityPoint[] {
  return stations.map(station => ({
    id: station.stationId, latitude: station.latitude, longitude: station.longitude,
    count: mode === "bikes" ? station.averageBikes : station.averageDocks,
  }));
}

export function heatmapData(points: AvailabilityPoint[]) {
  const observed = points.filter(point => point.count !== null);
  const data: FeatureCollection<Point> = {
    type: "FeatureCollection",
    features: observed.flatMap(point => point.count !== null && point.count > 0 ? [{
      type: "Feature" as const, id: point.id,
      geometry: { type: "Point" as const, coordinates: [point.longitude, point.latitude] },
      properties: { weight: point.count / REFERENCE_COUNT },
    }] : []),
  };
  return { data, observed: observed.length, positive: data.features.length };
}
