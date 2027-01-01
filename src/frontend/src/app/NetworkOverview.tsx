import { Bike, CircleAlert, LocateFixed, MapPin, ParkingCircle, RefreshCw, Search, WifiOff, X } from "lucide-react";
import type { ReactNode } from "react";
import type { BikeNetwork } from "../features/bikes/types";
import { formatTime } from "../features/bikes/availability";
import { lastKnownSummary, type NetworkStatus } from "../features/bikes/networkStatus";

export function Topbar({ term, onSearch, locating, onLocate, isFetching, onRefresh }: {
  term: string;
  onSearch: (term: string) => void;
  locating: boolean;
  onLocate: () => void;
  isFetching: boolean;
  onRefresh: () => void;
}) {
  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand-mark" aria-hidden>
          <svg width="29" height="29" viewBox="0 0 36 36" fill="none">
            <path d="M7 3.5C15 6 8 13 13.5 18C19 23 11 28 15 32" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity=".45"/>
            <path d="M21.5 5.5L27.5 11L21 19L26.5 29" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
            <circle cx="21.5" cy="5.5" r="2.6" fill="currentColor"/>
            <circle cx="21" cy="19" r="2.6" fill="currentColor"/>
            <circle cx="26.5" cy="29" r="2.6" fill="currentColor"/>
            <path d="M3.5 22.5H8M4 26.5H8.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" opacity=".45"/>
          </svg>
        </div>
        <h1 className="brand-name">Salvador <span>Mobility</span></h1>
      </div>
      <div className="search-field header-search" role="search">
        <Search size={19} aria-hidden />
        <input aria-label="Buscar estações" placeholder="Buscar estação ou endereço" value={term} onChange={event => onSearch(event.target.value)} />
        {term && <button type="button" className="icon-button clear-search" aria-label="Limpar busca" onClick={() => onSearch("")}><X size={17} aria-hidden /></button>}
      </div>
      <div className="header-actions">
        <button type="button" className="location-button" title="Minha localização" disabled={locating} onClick={onLocate}>
          <LocateFixed size={19} aria-hidden />
          <span>{locating ? "Localizando..." : "Minha localização"}</span>
        </button>
        <button type="button" className="refresh-button network-refresh" title="Atualizar" disabled={isFetching} onClick={onRefresh} aria-label="Atualizar">
          <RefreshCw size={18} className={isFetching ? "spinning" : ""} aria-hidden />
          <span>{isFetching ? "Atualizando..." : "Atualizar"}</span>
        </button>
      </div>
    </header>
  );
}

interface OverviewProps {
  data?: BikeNetwork;
  status: NetworkStatus;
  pending: boolean;
  isError: boolean;
}

export function NetworkOverview({ data, status, pending, isError }: OverviewProps) {
  const summary = lastKnownSummary(data?.stations ?? []);
  const fresh = status === "fresh" && !data?.summary.staleStations;
  const notice = isError
    ? "Não foi possível consultar a API. Os últimos dados carregados podem estar desatualizados."
    : status === "failed"
      ? "A última coleta falhou. As últimas leituras podem não refletir a disponibilidade atual."
      : status === "waiting"
        ? pending ? null : "Aguardando a primeira coleta da rede de bicicletas."
        : status === "overdue"
          ? "A fonte ou coleta está atrasada. Os dados exibidos são as últimas observações recebidas."
          : status === "periodic"
            ? "Dados coletados periodicamente, com mais de cinco minutos. A disponibilidade pode ter mudado."
            : null;
  const statusLabel = pending ? "Conectando" : status === "fresh" ? "Dados recentes" : status === "periodic" ? "Última coleta" : status === "overdue" ? "Coleta atrasada" : status === "failed" ? "Falha na coleta/API" : "Aguardando dados";
  return (
    <section className="network-status" aria-label="Situação da rede">
      <div className="network-strip">
        <div className="source-meta">
          <div className="source-heading">
            <strong>Bike Salvador</strong>
            <span className={"live-badge " + (status === "fresh" ? "on" : "off")} role="status"><i />{statusLabel}</span>
          </div>
          <div className="source-time">Atualização: {formatTime(data?.source.lastFeedUpdatedAt)} · coleta periódica</div>
        </div>
        <section className="network-kpis" aria-label="Resumo da rede">
          <Metric icon={<Bike size={16} />} label={fresh ? "Bicicletas" : "Bicicletas · última leitura"} value={summary.known ? summary.bikes : "—"} tone="green" />
          <Metric icon={<ParkingCircle size={16}/>} label={fresh ? "Vagas" : "Vagas · última leitura"} value={summary.known ? summary.docks : "—"} tone="blue" />
          <Metric icon={<MapPin size={16}/>} label="Estações operacionais" value={summary.known ? summary.operational + "/" + summary.known : "—"} tone="neutral" />
          <Metric icon={<CircleAlert size={16}/>} label="Estações sem bicicletas" value={summary.known ? summary.empty : "—"} tone="alert" />
        </section>
      </div>
      <div className="network-caption">
        <span>{fresh ? "Leituras recentes" : "Últimas leituras"} · {summary.known}/{data?.stations.length ?? 0} estações com leitura</span>
        {notice && <span className="network-notice" role="status"><WifiOff size={14} aria-hidden />{notice}</span>}
      </div>
    </section>
  );
}

function Metric({ icon, label, value, tone }: { icon: ReactNode; label: string; value: string | number; tone: string }) {
  return (
    <div className={"network-kpi " + tone}>
      <span className="kpi-value">{icon}<strong>{value}</strong></span>
      <small>{label}</small>
    </div>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <span>Salvador Mobility Hub · Projeto independente</span>
      <span>
        Dados: <a href="https://mobilitydatabase.org/feeds/gbfs/gbfs-bike_salvador" target="_blank" rel="noreferrer">Bike Salvador / GBFS</a>
        {" · "}<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
        {" · Horário de Salvador"}
      </span>
    </footer>
  );
}
