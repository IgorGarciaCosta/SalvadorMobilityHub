import { useQuery } from "@tanstack/react-query";
import { fetchStationHistory } from "./api";
import { historyRange, type HistoryPeriod } from "./history";

export interface HistorySelection {
  period: HistoryPeriod;
  asOf: number;
}

// The surrounding station panel owns this selection, so switching between
// stations and history preserves the chosen period and cached query.
export function useStationHistory(stationId: string, selection: HistorySelection, onSelectionChange: (selection: HistorySelection) => void) {
  const { period, asOf } = selection;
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
    else onSelectionChange({ period, asOf: Date.now() });
  }
  function setPeriod(next: HistoryPeriod) {
    if (next !== period) onSelectionChange({ period: next, asOf: Date.now() });
  }
  return { ...query, period, setPeriod, refresh };
}
