import type { BikeNetwork } from "./types";

const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

export async function fetchNetwork(signal: AbortSignal): Promise<BikeNetwork> {
  const response = await fetch(`${apiBase}/api/v1/bikes/network`, { signal });
  if (!response.ok)
    throw new Error("Não foi possível carregar os dados de bicicletas.");
  const payload: unknown = await response.json();
  if (!isBikeNetwork(payload)) throw new Error("Resposta inválida da API.");
  return payload;
}

function isBikeNetwork(value: unknown): value is BikeNetwork {
  return (
    typeof value === "object" &&
    value !== null &&
    "stations" in value &&
    Array.isArray(value.stations) &&
    "summary" in value &&
    typeof value.summary === "object" &&
    value.summary !== null &&
    "source" in value &&
    typeof value.source === "object" &&
    value.source !== null &&
    "isStale" in value &&
    typeof value.isStale === "boolean"
  );
}
