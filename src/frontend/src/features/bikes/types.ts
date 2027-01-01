export type Availability =
  "Unknown" | "Unavailable" | "Empty" | "Full" | "Limited" | "Available";

export interface Station {
  id: string;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
  capacity: number;
  bikes: number | null;
  docks: number | null;
  isInstalled: boolean | null;
  isRenting: boolean | null;
  isReturning: boolean | null;
  reportedAt: string | null;
  availability: Availability;
  isStale: boolean;
}

export interface BikeNetwork {
  stations: Station[];
  summary: {
    stations: number;
    operationalStations: number;
    bikes: number;
    docks: number;
    empty: number;
    full: number;
    staleStations: number;
  };
  source: {
    lastSuccessAt: string | null;
    lastFeedUpdatedAt: string | null;
    lastAttemptAt: string | null;
    lastAttemptSucceeded: boolean;
  };
  isStale: boolean;
  generatedAt: string;
}
