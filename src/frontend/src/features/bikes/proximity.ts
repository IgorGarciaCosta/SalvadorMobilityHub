import type { Station } from "./types";

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface UserLocation extends Coordinates {
  accuracy: number;
}

const radians = (degrees: number) => (degrees * Math.PI) / 180;

// Haversine distance: straight-line distance on Earth, not a walking route.
export function distanceMeters(from: Coordinates, to: Coordinates): number {
  const latitudeDelta = radians(to.latitude - from.latitude);
  const longitudeDelta = radians(to.longitude - from.longitude);
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(from.latitude)) *
      Math.cos(radians(to.latitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))));
}

export function rankByDistance(stations: Station[], origin: Coordinates) {
  const distances = new Map(
    stations.map((station) => [station.id, distanceMeters(origin, station)]),
  );
  return {
    stations: [...stations].sort(
      (a, b) =>
        distances.get(a.id)! - distances.get(b.id)! ||
        a.id.localeCompare(b.id),
    ),
    distances,
  };
}

const numberFormat = new Intl.NumberFormat("pt-BR", {
  maximumFractionDigits: 1,
});

export function formatDistance(meters: number): string {
  return meters < 1000
    ? `${Math.round(meters)} m`
    : `${numberFormat.format(meters / 1000)} km`;
}