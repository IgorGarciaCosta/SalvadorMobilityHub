import type { HistoryRange } from "./history";
import type { HeatmapHistory } from "./heatmap";
import { parseNetwork, parseStationHistory, parseHeatmapHistory } from "./contract";
import type { BikeNetwork, StationHistory } from "./types";

const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

export async function fetchNetwork(signal: AbortSignal): Promise<BikeNetwork> {
  const response = await fetch(`${apiBase}/api/v1/bikes/network`, { signal });
  if (!response.ok)
    throw new Error("Não foi possível carregar os dados de bicicletas.");
  return parseNetwork(await response.json());
}

export async function fetchHeatmapHistory(hour: string, signal: AbortSignal): Promise<HeatmapHistory> {
  const params = new URLSearchParams({ hour });
  const response = await fetch(`${apiBase}/api/v1/bikes/heatmap/history?${params}`, { signal });
  if (!response.ok) throw new Error("Não foi possível carregar o mapa de calor.");
  const history = parseHeatmapHistory(await response.json());
  if (Date.parse(history.from) !== Date.parse(hour)) throw new Error("Horário de histórico inválido.");
  return history;
}

export async function fetchStationHistory(stationId: string, range: HistoryRange, signal: AbortSignal): Promise<StationHistory> {
  const params = new URLSearchParams({
    from: range.from, to: range.to, intervalMinutes: String(range.intervalMinutes),
  });
  const response = await fetch(`${apiBase}/api/v1/bikes/stations/${encodeURIComponent(stationId)}/history?${params}`, { signal });
  if (!response.ok) throw new Error("Não foi possível carregar o histórico da estação.");
  const history = parseStationHistory(await response.json());
  if (history.stationId !== stationId || history.intervalMinutes !== range.intervalMinutes ||
    Date.parse(history.from) !== Date.parse(range.from) ||
    Date.parse(history.to) !== Date.parse(range.to))
    throw new Error("O histórico retornado não corresponde à estação ou ao período solicitado.");
  return history;
}
