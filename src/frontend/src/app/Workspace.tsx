import { lazy, Suspense, useRef, useState, type KeyboardEvent } from "react";
import { ChartNoAxesCombined, ChevronDown, ChevronUp, List, LocateFixed, MapPin, Search, X } from "lucide-react";
import { filterOptions, type StationFilter } from "../features/bikes/availability";
import { formatDistance } from "../features/bikes/proximity";
import { StationDetail, StationList } from "../features/bikes/StationList";
import type { useBikeDashboard } from "./useBikeDashboard";
import type { HistorySelection } from "../features/bikes/useStationHistory";

const BikeMap = lazy(() =>
  import("../features/bikes/BikeMap").then(module => ({ default: module.BikeMap })),
);
const StationHistoryPanel = lazy(() =>
  import("../features/bikes/StationHistoryPanel").then(module => ({ default: module.StationHistoryPanel })),
);

type Dashboard = ReturnType<typeof useBikeDashboard>;
type View = "stations" | "history";

export function Workspace({ dashboard: d }: { dashboard: Dashboard }) {
  const [requestedView, setRequestedView] = useState<View>("stations");
  const [expanded, setExpanded] = useState(false);
  const [historySelection, setHistorySelection] = useState<HistorySelection>(() => ({ period: "24h", asOf: Date.now() }));
  const stationTab = useRef<HTMLButtonElement>(null);
  const historyTab = useRef<HTMLButtonElement>(null);
  const view = requestedView === "history" && d.selected ? "history" : "stations";

  function selectStation(id: string, fromMap = false) {
    d.setSelectedId(id);
    if (!d.selected) setRequestedView("stations");
    setHistorySelection(current => ({ ...current, asOf: Date.now() }));
    setExpanded(true);
    if (fromMap && window.matchMedia("(max-width: 768px)").matches)
      requestAnimationFrame(() => document.getElementById("stations-panel")?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
  }

  function showView(next: View) {
    if (next === "history" && !d.selected) return;
    setRequestedView(next);
    setExpanded(true);
  }

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next = !d.selected || event.key === "Home" ? "stations" :
      event.key === "End" ? "history" : view === "stations" ? "history" : "stations";
    showView(next);
    (next === "stations" ? stationTab : historyTab).current?.focus();
  }

  function openHistory() {
    showView("history");
    historyTab.current?.focus();
  }

  return (
    <section className="workspace" aria-label="Mapa e estações">
      <MapPanel dashboard={d}
        onSelect={id => selectStation(id, true)}
        onSearch={term => { d.setTerm(term); setRequestedView("stations"); setExpanded(true); }}
        onFilter={filter => { d.setFilter(filter); setRequestedView("stations"); setExpanded(true); }}
        onLocate={() => { setRequestedView("stations"); setExpanded(true); d.geolocation.locate(); }} />
      <aside className={"stations-panel" + (expanded ? " drawer-expanded" : "")} id="stations-panel" aria-label="Painel de estações e histórico">
        <div className="drawer-header">
          <button className="drawer-toggle" type="button" aria-expanded={expanded} aria-controls="drawer-content" onClick={() => setExpanded(value => !value)}>
            <span className="drawer-grip" aria-hidden />
            <span>{d.selected ? d.selected.name : `${d.visibleStations.length} estações`}</span>
            {expanded ? <ChevronDown size={18} aria-hidden /> : <ChevronUp size={18} aria-hidden />}
          </button>
          <div className="panel-tabs" role="tablist" aria-label="Visualização da estação">
            <button ref={stationTab} id="stations-tab" role="tab" type="button" aria-selected={view === "stations"} aria-controls="station-tabpanel" tabIndex={view === "stations" ? 0 : -1} onKeyDown={onTabKey} onClick={() => showView("stations")}>
              <List size={17} aria-hidden /> Estações <span className="tab-count">{d.visibleStations.length}</span>
            </button>
            <button ref={historyTab} id="history-tab" role="tab" type="button" aria-selected={view === "history"} aria-controls="history-tabpanel" tabIndex={view === "history" ? 0 : -1} disabled={!d.selected} onKeyDown={onTabKey} onClick={() => showView("history")}>
              <ChartNoAxesCombined size={17} aria-hidden /> Histórico
            </button>
          </div>
        </div>
        <div className="drawer-content" id="drawer-content">
          <div id="station-tabpanel" role="tabpanel" aria-labelledby="stations-tab" hidden={view !== "stations"} className="tab-panel station-tabpanel">
            {view === "stations" && <>
              <div className="panel-top">
                <div className="panel-heading"><h2>Estações de bicicletas</h2><span>{d.filtered.length} de {d.allStations.length}</span></div>
                <p>{d.geolocation.location ? "Ordenadas pela distância até você" : "Selecione uma estação no mapa ou na lista."}</p>
                {(d.filter === "rent" || d.filter === "return") && d.allStations.some(station => station.isStale) && (
                  <small className="filter-notice" role="status">Inclui a última leitura disponível. Bicicletas e vagas não são garantidas.</small>
                )}
              </div>
              {d.selected && (
                <StationDetail station={d.selected} distance={d.selectedDistance}
                  onShowHistory={openHistory}
                  onClose={() => { d.setSelectedId(undefined); setRequestedView("stations"); }} />
              )}
              {d.isPending
                ? <p className="empty-list" role="status">Carregando estações.</p>
                : <StationList stations={d.visibleStations} distances={d.distances} selectedId={d.selected?.id} onSelect={id => selectStation(id)} />}
            </>}
          </div>
          <div id="history-tabpanel" role="tabpanel" aria-labelledby="history-tab" hidden={view !== "history"} className="tab-panel history-tabpanel">
            {view === "history" && d.selected && (
              <Suspense fallback={<div className="history-state" role="status">Carregando histórico...</div>}>
                <StationHistoryPanel station={d.selected} selection={historySelection} onSelectionChange={setHistorySelection} />
              </Suspense>
            )}
          </div>
        </div>
      </aside>
    </section>
  );
}

function MapPanel({ dashboard: d, onSelect, onSearch, onFilter, onLocate }: {
  dashboard: Dashboard;
  onSelect: (id: string) => void;
  onSearch: (term: string) => void;
  onFilter: (filter: StationFilter) => void;
  onLocate: () => void;
}) {
  const { geolocation } = d;
  const { location } = geolocation;
  return (
    <section className="map-panel" aria-label="Mapa de disponibilidade">
      <div className="map-toolbar">
        <div className="map-search-row">
          <label className="search-field">
            <Search size={19} aria-hidden />
            <input aria-label="Buscar estações" placeholder="Buscar estação ou endereço" value={d.term} onChange={event => onSearch(event.target.value)} />
            {d.term && <button type="button" className="icon-button clear-search" aria-label="Limpar busca" onClick={() => onSearch("")}><X size={17} aria-hidden /></button>}
          </label>
          <button type="button" className="location-button" title="Minha localização" disabled={geolocation.status === "loading"} onClick={onLocate}>
            <LocateFixed size={18} aria-hidden />
            <span>{geolocation.status === "loading" ? "Localizando..." : "Minha localização"}</span>
          </button>
        </div>
        <div className="map-filter-row">
          <div className="filters" aria-label="Filtrar estações">
            {filterOptions.map(item => (
              <button key={item.id} type="button" aria-pressed={d.filter === item.id} className={d.filter === item.id ? "active" : ""} onClick={() => onFilter(item.id)}>{item.label}</button>
            ))}
          </div>
          {location || geolocation.status === "loading" ? (
            <button type="button" className="location-clear" onClick={geolocation.clear}>Limpar</button>
          ) : <span className="map-count"><MapPin size={14} aria-hidden /> {d.filtered.length} visíveis</span>}
        </div>
        <span className="location-status" role="status">{geolocation.message || (location ? `Estações por proximidade · Precisão ±${formatDistance(location.accuracy)}` : "")}</span>
      </div>
      <Suspense fallback={<div className="map-frame" role="status">Carregando mapa...</div>}>
        <BikeMap stations={d.visibleStations} location={location} selected={d.selected} onSelect={onSelect} />
      </Suspense>
    </section>
  );
}
