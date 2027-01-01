import { parseNetwork } from "./contract";
import type { BikeNetwork } from "./types";

const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

export async function fetchNetwork(signal: AbortSignal): Promise<BikeNetwork> {
  const response = await fetch(`${apiBase}/api/v1/bikes/network`, { signal });
  if (!response.ok)
    throw new Error("Não foi possível carregar os dados de bicicletas.");
  return parseNetwork(await response.json());
}
