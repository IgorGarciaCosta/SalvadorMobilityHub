import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { fetchStationHistory } from "./api";
import { historyRange, type HistoryPeriod } from "./history";

export function useStationHistory(stationId: string) {
  const [period, updatePeriod] = useState<HistoryPeriod>("24h");
  const [asOf, setAsOf] = useState(Date.now);
  const range = historyRange(period, asOf);
  const query = useQuery({
    queryKey: ["bike-history", stationId, range.from, range.to, range.intervalMinutes],
    queryFn: ({ signal }) => fetchStationHistory(stationId, range, signal),
    staleTime: 60_000,
    retry: 1,
    refetchOnWindowFocus: false,
  });
  function refresh() {
    if (Date.now() === asOf) void query.refetch();
    else setAsOf(Date.now());
  }
  function setPeriod(next: HistoryPeriod) {
    if (next !== period) {
      updatePeriod(next);
      setAsOf(Date.now());
    }
  }
  return { ...query, period, setPeriod, refresh };
}
