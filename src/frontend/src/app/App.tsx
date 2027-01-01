import { lazy, Suspense, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  Bike,
  CircleAlert,
  Globe2,
  LocateFixed,
  MapPin,
  ParkingCircle,
  RefreshCw,
  Search,
  WifiOff,
} from "lucide-react";
import { fetchNetwork } from "../features/bikes/api";
import {
  filterOptions,
  filterStations,
  formatTime,
  type StationFilter,
} from "../features/bikes/availability";
const BikeMap = lazy(() =>
  import("../features/bikes/BikeMap").then((module) => ({
    default: module.BikeMap,
  })),
);
import { StationDetail, StationList } from "../features/bikes/StationList";
import { formatDistance, rankByDistance } from "../features/bikes/proximity";
import { useGeolocation } from "../features/bikes/useGeolocation";

const emptyStations: never[] = [];

export default function App() {
  const { data, isPending, isError, isFetching, refetch } = useQuery({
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
  const { location } = geolocation;
  const allStations = data?.stations ?? emptyStations;
  const filtered = useMemo(
    () => filterStations(allStations, term, filter),
    [allStations, term, filter],
  );
  const ranked = useMemo(
    () => (location ? rankByDistance(filtered, location) : null),
    [filtered, location],
  );
  const visibleStations = ranked?.stations ?? filtered;
  const selected = visibleStations.find((station) => station.id === selectedId);
  const selectedDistance = selected ? ranked?.distances.get(selected.id) : undefined;
  const live = Boolean(data && !data.isStale && !isError);
  const noFreshData =
    !data ||
    (data.summary.operationalStations === 0 && data.summary.staleStations > 0);
  const summary = data?.summary;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">
            <Bike size={26} strokeWidth={2.2} aria-hidden />
          </div>
          <div>
            <span className="brand-name">
              Salvador<span>Mobility</span>
            </span>
            <span className="brand-caption">INTELIGÊNCIA URBANA</span>
          </div>
        </div>
        <div className="header-meta">
          <span className="city">
            <MapPin size={16} /> Salvador, Bahia
          </span>
          <span className={"live-badge " + (live ? "on" : "off")} role="status">
            <i />
            {live
              ? "Dados ao vivo"
              : isPending
                ? "Conectando"
                : "Dados não atualizados"}
          </span>
        </div>
      </header>
      <main>
        <section className="intro">
          <div>
            <div className="eyebrow">
              <span className="section-dot" /> MOBILIDADE ATIVA / 01
            </div>
            <h1>Explore Salvador de bike.</h1>
            <p>
              Acompanhe bicicletas, vagas e a disponibilidade das estações da
              cidade.
            </p>
          </div>
          <div className="source-meta">
            <strong>
              <Activity size={16} /> Rede Bike Salvador
            </strong>
            <span>
              Última atualização: {formatTime(data?.source.lastFeedUpdatedAt)}
            </span>
            <button
              className="refresh-button"
              disabled={isFetching}
              onClick={() => void refetch()}
            >
              <RefreshCw size={15} className={isFetching ? "spinning" : ""} />{" "}
              {isFetching ? "Atualizando..." : "Atualizar"}
            </button>
          </div>
        </section>

        {(isError || data?.isStale || (data && data.stations.length === 0)) && (
          <div className="notice" role="status">
            <WifiOff size={19} aria-hidden />
            <span>
              {isError
                ? "Não foi possível consultar a API. A última informação carregada, se houver, pode estar desatualizada."
                : data?.stations.length === 0
                  ? "Aguardando a primeira coleta da rede de bicicletas."
                  : "A fonte está atrasada ou indisponível. Os dados exibidos são os últimos recebidos."}
            </span>
          </div>
        )}

        <section className="metrics" aria-label="Resumo da rede">
          <Metric
            icon={<Bike />}
            label="Bicicletas disponíveis"
            value={noFreshData ? "—" : (summary?.bikes ?? "—")}
            tone="green"
            detail="Em estações operacionais"
          />
          <Metric
            icon={<ParkingCircle />}
            label="Vagas livres"
            value={noFreshData ? "—" : (summary?.docks ?? "—")}
            tone="blue"
            detail="Para devolução"
          />
          <Metric
            icon={<MapPin />}
            label="Estações ativas"
            value={
              summary
                ? String(summary.operationalStations) + "/" + summary.stations
                : "—"
            }
            tone="neutral"
            detail="Na rede de Salvador"
          />
          <Metric
            icon={<CircleAlert />}
            label="Estações sem bikes"
            value={noFreshData ? "—" : (summary?.empty ?? "—")}
            tone="orange"
            detail="Em estações operacionais"
          />
        </section>

        <section className="workspace" aria-label="Mapa e estações">
          <aside className="stations-panel" id="stations-panel">
            <div className="panel-top">
              <div className="panel-heading">
                <h2>Estações</h2>
                <span>
                  {filtered.length} de {allStations.length}
                </span>
              </div>
              <label className="search-field">
                <Search size={18} />
                <input
                  aria-label="Buscar estações"
                  placeholder="Buscar por nome ou endereço"
                  value={term}
                  onChange={(event) => setTerm(event.target.value)}
                />
              </label>
              <div className="filters" aria-label="Filtrar estações">
                {filterOptions.map((item) => (
                  <button
                    key={item.id}
                    aria-pressed={filter === item.id}
                    className={filter === item.id ? "active" : ""}
                    onClick={() => setFilter(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            {selected && (
              <StationDetail
                station={selected}
                distance={selectedDistance}
                onClose={() => setSelectedId(undefined)}
              />
            )}
            {isPending ? (
              <p className="empty-list" role="status">
                Carregando estações…
              </p>
            ) : (
              <StationList
                stations={visibleStations}
                distances={ranked?.distances}
                selectedId={selected?.id}
                onSelect={setSelectedId}
              />
            )}
          </aside>
          <section className="map-panel">
            <div className="map-title">
              <div>
                <Globe2 size={18} />
                <h2>Mapa de disponibilidade</h2>
              </div>
              <span>{filtered.length} estações visíveis</span>
            </div>
            <div className="location-toolbar">
              <button
                type="button"
                className="location-button"
                disabled={geolocation.status === "loading"}
                onClick={geolocation.locate}
              >
                <LocateFixed size={17} aria-hidden />
                {geolocation.status === "loading" ? "Localizando..." : "Minha localização"}
              </button>
              {(location || geolocation.status === "loading") && (
                <button type="button" className="location-clear" onClick={geolocation.clear}>
                  Limpar
                </button>
              )}
              <span className="location-status" role="status">
                {geolocation.message ||
                  (location
                    ? `Estações por proximidade · Precisão ±${formatDistance(location.accuracy)}`
                    : "")}
              </span>
            </div>
            <Suspense
              fallback={
                <div className="map-frame" role="status">
                  Carregando mapa...
                </div>
              }
            >
              <BikeMap
                stations={visibleStations}
                location={location}
                selected={selected}
                onSelect={(id) => {
                  setSelectedId(id);
                  if (window.matchMedia("(max-width: 700px)").matches)
                    requestAnimationFrame(() =>
                      document
                        .getElementById("stations-panel")
                        ?.scrollIntoView({
                          block: "start",
                          behavior: "smooth",
                        }),
                    );
                }}
              />
            </Suspense>
          </section>
        </section>
        <footer className="footer">
          <span>
            <i className="section-dot" /> SalvadorMobilityHub · Projeto
            independente
          </span>
          <span>
            Dados:{" "}
            <a
              href="https://mobilitydatabase.org/feeds/gbfs/gbfs-bike_salvador"
              target="_blank"
              rel="noreferrer"
            >
              Bike Salvador / GBFS
            </a>{" "}
            ·{" "}
            <a
              href="https://creativecommons.org/licenses/by/4.0/"
              target="_blank"
              rel="noreferrer"
            >
              CC BY 4.0
            </a>{" "}
            · horários de Salvador
          </span>
        </footer>
      </main>
    </div>
  );
}

function Metric({
  icon,
  label,
  value,
  tone,
  detail,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  tone: string;
  detail: string;
}) {
  return (
    <article className={"metric " + tone}>
      <div className="metric-top">
        <span>{label}</span>
        <div className="metric-icon">{icon}</div>
      </div>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}
