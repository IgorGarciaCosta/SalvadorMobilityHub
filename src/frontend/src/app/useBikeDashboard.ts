import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchNetwork } from "../features/bikes/api";
import { filterStations, type StationFilter } from "../features/bikes/availability";
import { rankByDistance } from "../features/bikes/proximity";
import { type Station } from "../features/bikes/types";
import { useGeolocation } from "../features/bikes/useGeolocation";

const emptyStations: Station[] = [];

export function useBikeDashboard() {
  const query = useQuery({
    queryKey: ["bike-network"],
    queryFn: ({ signal }) => fetchNetwork(signal),
    refetchInterval: 30_000,
    staleTime: 20_000,
    retry: 1,
  });
  const [term, setTerm] = useState("");
  const [filter, setFilter] = useState<StationFilter>("all");
  const [selectedId, setSelectedId] = useState<string>();
  const geolocation = useGeolocation();
  const allStations = useMemo(
    () => (query.data?.stations ?? emptyStations).map((station) =>
      query.isError ? { ...station, isStale: true } : station,
    ),
    [query.data, query.isError],
  );
  const filtered = useMemo(
    () => filterStations(allStations, term, filter),
    [allStations, term, filter],
  );
  const ranked = useMemo(
    () => geolocation.location ? rankByDistance(filtered, geolocation.location) : null,
    [filtered, geolocation.location],
  );
  const visibleStations = ranked?.stations ?? filtered;
  const selected = visibleStations.find((station) => station.id === selectedId);

  return {
    ...query,
    term, setTerm, filter, setFilter, selectedId, setSelectedId,
    geolocation, allStations, filtered, visibleStations, selected,
    distances: ranked?.distances,
    selectedDistance: selected ? ranked?.distances.get(selected.id) : undefined,
  };
}
