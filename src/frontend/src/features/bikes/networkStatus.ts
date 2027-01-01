import type { BikeNetwork, Station } from "./types";

export type NetworkStatus = "fresh" | "periodic" | "overdue" | "failed" | "waiting";

const configuredInterval = Number(import.meta.env.VITE_COLLECTION_INTERVAL_MINUTES);
const isDevApi = (import.meta.env.VITE_API_BASE_URL ?? "").includes("salvador-mobility-api-dev-");
const expectedMinutes = configuredInterval > 0 ? configuredInterval : isDevApi ? 60 : 15;

export function networkStatus(data: BikeNetwork | undefined, isError: boolean, now = Date.now(), intervalMinutes = expectedMinutes): NetworkStatus {
  if (isError) return "failed";
  if (!data || data.stations.length === 0) return "waiting";
  if (!data.source.lastAttemptSucceeded) return "failed";
  const newest = data.source.lastFeedUpdatedAt;
  const collected = data.source.lastSuccessAt;
  if (!newest || !collected) return "waiting";
  const age = Math.max(now - Date.parse(newest), now - Date.parse(collected));
  // Allow five minutes beyond the expected schedule for best-effort cron delay.
  if (age > (intervalMinutes + 5) * 60_000) return "overdue";
  return data.isStale || age > 5 * 60_000 ? "periodic" : "fresh";
}

export function lastKnownSummary(stations: Station[]) {
  const known = stations.filter(s => s.reportedAt !== null &&
    s.bikes !== null && s.docks !== null &&
    s.isInstalled !== null && s.isRenting !== null && s.isReturning !== null);
  const operational = known.filter(s => s.isInstalled && s.isRenting && s.isReturning);
  return {
    known: known.length,
    operational: operational.length,
    bikes: operational.reduce((sum, s) => sum + s.bikes!, 0),
    docks: operational.reduce((sum, s) => sum + s.docks!, 0),
    empty: operational.filter(s => s.bikes === 0).length,
  };
}
