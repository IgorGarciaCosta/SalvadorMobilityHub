import type { Availability, Station } from "./types";

export const colors: Record<Availability, string> = {
  Available: "#16846c",
  Limited: "#d9912b",
  Empty: "#d34d40",
  Full: "#467bb7",
  Unavailable: "#74827f",
  Unknown: "#74827f",
};

export const labels: Record<Availability, string> = {
  Available: "Disponível",
  Limited: "Poucas bicicletas ou vagas",
  Empty: "Sem bicicletas",
  Full: "Sem vagas",
  Unavailable: "Indisponível",
  Unknown: "Sem informação",
};

export type StationFilter = "all" | "rent" | "return" | "unavailable";

export const filterOptions: { id: StationFilter; label: string }[] = [
  { id: "all", label: "Todas" },
  { id: "rent", label: "Com bicicleta" },
  { id: "return", label: "Vaga livre" },
  { id: "unavailable", label: "Indisponível" },
];

export function stationColor(station: Station): string {
  return station.isStale ? colors.Unknown : colors[station.availability];
}

export function stationLabel(station: Station): string {
  return station.isStale
    ? "Dados desatualizados"
    : labels[station.availability];
}

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function filterStations(
  stations: Station[],
  term: string,
  filter: StationFilter,
): Station[] {
  const search = normalize(term.trim());
  return stations.filter((station) => {
    if (
      search &&
      !normalize(station.name + " " + (station.address ?? "")).includes(search)
    )
      return false;
    if (filter === "rent")
      return (
        station.reportedAt !== null &&
        station.isInstalled === true &&
        station.isRenting === true &&
        (station.bikes ?? 0) > 0
      );
    if (filter === "return")
      return (
        station.reportedAt !== null &&
        station.isInstalled === true &&
        station.isReturning === true &&
        (station.docks ?? 0) > 0
      );
    if (filter === "unavailable")
      return !station.isStale && station.availability === "Unavailable";
    return true;
  });
}

const timeFormat = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Bahia",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});
export function formatTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "—" : timeFormat.format(date);
}
