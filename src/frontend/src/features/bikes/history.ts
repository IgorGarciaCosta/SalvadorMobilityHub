import type { StationHistory } from "./types";

export const historyPeriods = [
  { id: "24h", label: "24 h", slots: 24, intervalMinutes: 60 },
  { id: "7d", label: "7 dias", slots: 168, intervalMinutes: 60 },
  { id: "30d", label: "30 dias", slots: 30, intervalMinutes: 1440 },
] as const;
export type HistoryPeriod = typeof historyPeriods[number]["id"];
export type HistoryRange = { from: string; to: string; intervalMinutes: number };

const bahiaOrigin = 3 * 60 * 60_000;

// Daily bins start at midnight in Salvador (UTC-03). Include the current
// partial interval without inventing observations for the rest of that interval.
export function historyRange(period: HistoryPeriod, now: number): HistoryRange {
  const config = historyPeriods.find(item => item.id === period)!;
  const step = config.intervalMinutes * 60_000;
  const lastStart = bahiaOrigin + Math.floor((now - 1 - bahiaOrigin) / step) * step;
  return {
    from: new Date(lastStart - (config.slots - 1) * step).toISOString(),
    to: new Date(now).toISOString(),
    intervalMinutes: config.intervalMinutes,
  };
}

export function historySlots(history: StationHistory) {
  const step = history.intervalMinutes * 60_000;
  const from = bahiaOrigin + Math.floor((Date.parse(history.from) - bahiaOrigin) / step) * step;
  const byTimestamp = new Map(history.points.map(point => [Date.parse(point.bucketStart), point]));
  return Array.from({ length: history.expectedBuckets }, (_, index) => {
    const timestamp = from + step * index;
    const point = byTimestamp.get(timestamp);
    return {
      timestamp,
      bikes: point?.averageBikes ?? null,
      docks: point?.averageDocks ?? null,
      samples: point?.samples ?? 0,
    };
  });
}

export function historySummary(history: StationHistory) {
  const total = history.totalSamples;
  const points = [...history.points].sort((a, b) => Date.parse(a.bucketStart) - Date.parse(b.bucketStart));
  const bikePeak = points.reduce<typeof points[number] | null>((peak, p) => !peak || p.maxBikes > peak.maxBikes ? p : peak, null);
  const dockPeak = points.reduce<typeof points[number] | null>((peak, p) => !peak || p.maxDocks > peak.maxDocks ? p : peak, null);
  return {
    averageBikes: total ? points.reduce((sum, p) => sum + p.averageBikes * p.samples, 0) / total : null,
    averageDocks: total ? points.reduce((sum, p) => sum + p.averageDocks * p.samples, 0) / total : null,
    minBikes: total ? Math.min(...points.map(p => p.minBikes)) : null,
    maxBikes: bikePeak?.maxBikes ?? null,
    bikePeakAt: bikePeak?.bucketStart ?? null,
    minDocks: total ? Math.min(...points.map(p => p.minDocks)) : null,
    maxDocks: dockPeak?.maxDocks ?? null,
    dockPeakAt: dockPeak?.bucketStart ?? null,
    emptySamples: points.reduce((sum, p) => sum + p.emptySamples, 0),
    fullSamples: points.reduce((sum, p) => sum + p.fullSamples, 0),
    coverage: history.expectedBuckets ? history.observedBuckets / history.expectedBuckets : 0,
  };
}

export function formatHistoryTime(timestamp: number | string, daily = false) {
  const value = typeof timestamp === "string" ? Date.parse(timestamp) : timestamp;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Bahia",
    day: "2-digit", month: "2-digit",
    ...(daily ? {} : { hour: "2-digit", minute: "2-digit" }),
  }).format(value);
}

export function formatHistoryValue(value: number | null) {
  return value === null ? "—" : value.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
}
