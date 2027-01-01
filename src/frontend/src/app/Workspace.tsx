import { lazy, Suspense } from "react";
import { Globe2, LocateFixed, Search } from "lucide-react";
import { filterOptions } from "../features/bikes/availability";
import { formatDistance } from "../features/bikes/proximity";
import { StationDetail, StationList } from "../features/bikes/StationList";
import type { useBikeDashboard } from "./useBikeDashboard";

const BikeMap = lazy(() =>
  import("../features/bikes/BikeMap").then((module) => ({ default: module.BikeMap })),
);

type Dashboard = ReturnType<typeof useBikeDashboard>;

export function StationPanel({ dashboard: d }: { dashboard: Dashboard }) {
  return (
    <aside className="stations-panel" id="stations-panel">
      <div className="panel-top">
        <div className="panel-heading"><h2>Estações</h2><span>{d.filtered.length} de {d.allStations.length}</span></div>
        <label className="search-field">
          <Search size={18} />
          <input aria-label="Buscar estações" placeholder="Buscar por nome ou endereço" value={d.term} onChange={(event) => d.setTerm(event.target.value)} />
        </label>
        <div className="filters" aria-label="Filtrar estações">
          {filterOptions.map((item) => (
            <button key={item.id} aria-pressed={d.filter === item.id} className={d.filter === item.id ? "active" : ""} onClick={() => d.setFilter(item.id)}>{item.label}</button>
          ))}
        </div>
        {(d.filter === "rent" || d.filter === "return") && d.allStations.some((station) => station.isStale) && (
          <small className="filter-notice" role="status">Inclui a última leitura disponível. Bicicletas e vagas não são garantidas.</small>
        )}
      </div>
      {d.selected && <StationDetail station={d.selected} distance={d.selectedDistance} onClose={() => d.setSelectedId(undefined)} />}
      {d.isPending
        ? <p className="empty-list" role="status">Carregando estações.</p>
        : <StationList stations={d.visibleStations} distances={d.distances} selectedId={d.selected?.id} onSelect={d.setSelectedId} />}
    </aside>
  );
}

export function MapPanel({ dashboard: d }: { dashboard: Dashboard }) {
  const { geolocation } = d;
  const { location } = geolocation;
  function selectFromMap(id: string) {
    d.setSelectedId(id);
    if (window.matchMedia("(max-width: 700px)").matches)
      requestAnimationFrame(() => document.getElementById("stations-panel")?.scrollIntoView({ block: "start", behavior: "smooth" }));
  }
  return (
    <section className="map-panel">
      <div className="map-title">
        <div><Globe2 size={18} /><h2>Mapa de disponibilidade</h2></div>
        <span>{d.filtered.length} estações visíveis</span>
      </div>
      <div className="location-toolbar">
        <button type="button" className="location-button" disabled={geolocation.status === "loading"} onClick={geolocation.locate}>
          <LocateFixed size={17} aria-hidden />
          {geolocation.status === "loading" ? "Localizando..." : "Minha localização"}
        </button>
        {(location || geolocation.status === "loading") && <button type="button" className="location-clear" onClick={geolocation.clear}>Limpar</button>}
        <span className="location-status" role="status">{geolocation.message || (location ? `Estações por proximidade · Precisão ±${formatDistance(location.accuracy)}` : "")}</span>
      </div>
      <Suspense fallback={<div className="map-frame" role="status">Carregando mapa...</div>}>
        <BikeMap stations={d.visibleStations} location={location} selected={d.selected} onSelect={selectFromMap} />
      </Suspense>
    </section>
  );
}
