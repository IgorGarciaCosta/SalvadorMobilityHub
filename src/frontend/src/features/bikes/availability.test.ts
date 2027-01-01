import { describe, expect, it } from "vitest";
import { filterStations, stationColor, stationLabel } from "./availability";
import type { Station } from "./types";

const station: Station = {
  id: "1",
  name: "Estação Pelourinho",
  address: "Centro Histórico",
  latitude: -12.97,
  longitude: -38.5,
  capacity: 12,
  bikes: 4,
  docks: 8,
  isInstalled: true,
  isRenting: true,
  isReturning: true,
  reportedAt: "2026-12-31T21:00:00Z",
  availability: "Available",
  isStale: false,
};
describe("station filters and status", () => {
  it("searches accent-insensitively", () =>
    expect(filterStations([station], "historico", "all")).toHaveLength(1));
  it("filters rental availability", () =>
    expect(
      filterStations(
        [station, { ...station, id: "2", bikes: 0 }],
        "",
        "rent",
      ).map((x) => x.id),
    ).toEqual(["1"]));
  it("filters returning availability", () =>
    expect(
      filterStations([{ ...station, docks: 0 }], "", "return"),
    ).toHaveLength(0));
  it("keeps last-known rental observations when stale", () =>
    expect(
      filterStations([{ ...station, isStale: true }], "", "rent"),
    ).toHaveLength(1));
  it("does not include unknown observations in availability filters", () => {
    expect(filterStations([{ ...station, reportedAt: null }], "", "rent")).toHaveLength(0);
    expect(filterStations([{ ...station, docks: null }], "", "return")).toHaveLength(0);
  });
  it("only includes confirmed unavailable stations, not limited, empty, full or unknown", () => {
    const stations: Station[] = [
      station,
      { ...station, id: "2", availability: "Limited", bikes: 1 },
      { ...station, id: "3", availability: "Empty", bikes: 0 },
      { ...station, id: "4", availability: "Full", docks: 0 },
      { ...station, id: "5", availability: "Unknown", reportedAt: null },
      { ...station, id: "6", availability: "Unavailable", isInstalled: false },
      { ...station, id: "7", availability: "Unavailable", isStale: true },
    ];
    expect(filterStations(stations, "", "unavailable").map(x => x.id)).toEqual(["6"]);
  });
  it("marks outdated stations distinctly", () => {
    const stale = { ...station, isStale: true };
    expect(stationColor(stale)).toBe("#74827f");
    expect(stationLabel(stale)).toBe("Dados desatualizados");
    expect(filterStations([stale], "", "unavailable")).toHaveLength(0);
  });
});
