import { lazy, Suspense, useRef, useState, type KeyboardEvent, type Dispatch, type SetStateAction } from "react";
import { BarChart3, ChartNoAxesCombined, ChevronDown, ChevronUp, List, MapPin } from "lucide-react";
import { filterOptions, type StationFilter } from "../features/bikes/availability";
import { StationFilterIcon } from "../features/bikes/StationFilterIcon";
import { formatDistance } from "../features/bikes/proximity";
import { networkStatus } from "../features/bikes/networkStatus";
import { StationDetail, StationList } from "../features/bikes/StationList";
import type { useBikeDashboard } from "./useBikeDashboard";
import type { HistorySelection } from "../features/bikes/useStationHistory";
import { NetworkStatistics } from "./NetworkOverview";

const BikeMap = lazy(() =>
  import("../features/bikes/BikeMap").then(module => ({ default: module.BikeMap })),
);
const StationHistoryPanel = lazy(() =>
  import("../features/bikes/StationHistoryPanel").then(module => ({ default: module.StationHistoryPanel })),
);

type Dashboard = ReturnType<typeof useBikeDashboard>;
export type View = "stations" | "history" | "statistics";

export function Workspace({ dashboard: d, requestedView, setRequestedView, expanded, setExpanded }: {
  dashboard: Dashboard;
  requestedView: View;
  setRequestedView: Dispatch<SetStateAction<View>>;
  expanded: boolean;
  setExpanded: Dispatch<SetStateAction<boolean>>;
}) {
  const [historySelection, setHistorySelection] = useState<HistorySelection>(() => ({ period: "24h", asOf: Date.now() }));
  const stationTab = useRef<HTMLButtonElement>(null);
  const historyTab = useRef<HTMLButtonElement>(null);
  const statisticsTab = useRef<HTMLButtonElement>(null);
  const view = requestedView === "history" && !d.selected ? "stations" : requestedView;

  function selectStation(id: string, fromMap = false) {
    d.setSelectedId(id);
    if (view !== "history" || !d.selected) setRequestedView("stations");
    setHistorySelection(current => ({ ...current, asOf: Date.now() }));
    setExpanded(true);
    if (fromMap && window.matchMedia("(max-width: 768px)").matches)
      requestAnimationFrame(() => document.getElementById("stations-panel")?.scrollIntoView({
        block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      }));
  }

  function showView(next: View) {
    if (next === "history" && !d.selected) return;
    setRequestedView(next);
    setExpanded(true);
  }

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const available: View[] = d.selected ? ["stations", "history", "statistics"] : ["stations", "statistics"];
    const index = available.indexOf(view);
    const next = event.key === "Home" ? available[0] : event.key === "End" ? available.at(-1)! :
      available[(index + (event.key === "ArrowRight" ? 1 : -1) + available.length) % available.length];
    showView(next);
    ({ stations: stationTab, history: historyTab, statistics: statisticsTab })[next].current?.focus();
  }

  function openHistory() {
    showView("history");
    historyTab.current?.focus();
  }

  return (
    <section className="workspace" aria-label="Mapa e estações">
      <MapPanel dashboard={d}
        onSelect={id => selectStation(id, true)}
        onFilter={filter => { d.setFilter(filter); setRequestedView("stations"); setExpanded(true); }}
        onLocate={() => { setRequestedView("stations"); setExpanded(true); d.geolocation.locate(); }} />
      <aside className={"stations-panel" + (expanded ? " drawer-expanded" : "")} id="stations-panel" aria-label="Painel de estações e histórico">
        <div className="drawer-header">
          <button className="drawer-toggle" type="button" aria-expanded={expanded} aria-controls="drawer-content" onClick={() => setExpanded(value => !value)}>
            <span className="drawer-grip" aria-hidden />
            <span>{view === "statistics" ? "Estatísticas da rede" : d.selected ? d.selected.name : `${d.visibleStations.length} estações`}</span>
            {expanded ? <ChevronDown size={18} aria-hidden /> : <ChevronUp size={18} aria-hidden />}
          </button>
          <div className="panel-tabs" role="tablist" aria-label="Visualização de dados">
            <button ref={stationTab} id="stations-tab" role="tab" type="button" aria-selected={view === "stations"} aria-controls="station-tabpanel" tabIndex={view === "stations" ? 0 : -1} onKeyDown={onTabKey} onClick={() => showView("stations")}>
              <List size={16} aria-hidden /> Estações
            </button>
            <button ref={historyTab} id="history-tab" role="tab" type="button" aria-selected={view === "history"} aria-controls="history-tabpanel" tabIndex={view === "history" ? 0 : -1} disabled={!d.selected} onKeyDown={onTabKey} onClick={() => showView("history")}>
              <ChartNoAxesCombined size={16} aria-hidden /> Histórico
            </button>
            <button ref={statisticsTab} id="statistics-tab" role="tab" type="button" aria-selected={view === "statistics"} aria-controls="statistics-tabpanel" tabIndex={view === "statistics" ? 0 : -1} onKeyDown={onTabKey} onClick={() => showView("statistics")}>
              <BarChart3 size={16} aria-hidden /> Estatísticas
            </button>
          </div>
        </div>
        <div className="drawer-content" id="drawer-content">
          <div id="station-tabpanel" role="tabpanel" aria-labelledby="stations-tab" hidden={view !== "stations"} className="tab-panel station-tabpanel">
            {view === "stations" && <>
              <div className="panel-top">
                <div className="panel-heading"><h2>{d.filtered.length} estações</h2><span>{d.filtered.length === d.allStations.length ? "" : `de ${d.allStations.length}`}</span></div>
                {d.geolocation.location && <p>Mais próximas primeiro</p>}
                {(d.filter === "rent" || d.filter === "return") && d.allStations.some(station => station.isStale) && (
                  <small className="filter-notice" role="status">Últimas leituras. Bicicletas e vagas não são garantidas.</small>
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
          <div id="statistics-tabpanel" role="tabpanel" aria-labelledby="statistics-tab" hidden={view !== "statistics"} className="tab-panel">
            {view === "statistics" && <NetworkStatistics data={d.data ? { ...d.data, stations: d.allStations } : undefined} status={networkStatus(d.data, d.isError)} />}
          </div>
        </div>
      </aside>
    </section>
  );
}

function MapPanel({ dashboard: d, onSelect, onFilter, onLocate }: {
  dashboard: Dashboard;
  onSelect: (id: string) => void;
  onFilter: (filter: StationFilter) => void;
  onLocate: () => void;
}) {
  const { geolocation } = d;
  const { location } = geolocation;
  return (
    <section className="map-panel" aria-label="Mapa de disponibilidade">
      <div className="map-toolbar">
        <div className="map-filter-row">
          <div className="filters" aria-label="Filtrar estações">
            {filterOptions.map(item => (
              <button key={item.id} type="button" aria-pressed={d.filter === item.id} className={d.filter === item.id ? "active" : ""} onClick={() => onFilter(item.id)}><StationFilterIcon filter={item.id} /><span>{item.label}</span></button>
            ))}
          </div>
          {location || geolocation.status === "loading" ? (
            <button type="button" className="location-clear" onClick={geolocation.clear}>Limpar</button>
          ) : <span className="map-count"><MapPin size={14} aria-hidden /> {d.filtered.length} visíveis</span>}
        </div>
        <span className="location-status" role="status">{geolocation.message || (location ? `Estações por proximidade · Precisão ±${formatDistance(location.accuracy)}` : "")}</span>
      </div>
      <Suspense fallback={<div className="map-frame" role="status">Carregando mapa...</div>}>
        <BikeMap stations={d.visibleStations} allStations={d.allStations} location={location} selected={d.selected} onSelect={onSelect}
          onLocate={onLocate} locating={geolocation.status === "loading"}
          onRefresh={() => void d.refetch()} isFetching={d.isFetching} />
      </Suspense>
    </section>
  );
}
