import { Bike, CircleAlert, MapPin, ParkingCircle, Search, WifiOff, X } from "lucide-react";
import type { ReactNode } from "react";
import type { BikeNetwork } from "../features/bikes/types";
import { colors, formatTime, labels } from "../features/bikes/availability";
import { lastKnownSummary, type NetworkStatus } from "../features/bikes/networkStatus";

export function Topbar({ term, onSearch }: { term: string; onSearch: (term: string) => void }) {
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
  const notice = isError
    ? "Não foi possível consultar a API. Tente atualizar."
    : status === "failed"
      ? "A última coleta falhou. A disponibilidade pode ter mudado."
      : status === "waiting"
        ? pending ? null : "Aguardando a primeira coleta."
        : status === "overdue"
          ? "A fonte ou coleta está atrasada. Exibindo as últimas leituras."
          : status === "periodic"
            ? "A disponibilidade pode ter mudado desde a coleta."
            : null;
  const statusLabel = pending ? "Conectando" : status === "fresh" ? "Dados recentes" : status === "periodic" ? "Última coleta" : status === "overdue" ? "Coleta atrasada" : status === "failed" ? "Falha na coleta/API" : "Aguardando dados";
  return (
    <section className="network-status" aria-label="Situação da rede">
      <div className="source-meta">
        <div className="source-heading">
          <strong>Bike Salvador</strong>
          <span className={"live-badge " + (status === "fresh" ? "on" : "off")} role="status"><i />{statusLabel}</span>
          <span className="source-time" title="Última atualização da fonte">· {formatTime(data?.source.lastFeedUpdatedAt)}</span>
        </div>
        {notice && <span className="network-notice" role="status"><WifiOff size={13} aria-hidden />{notice}</span>}
      </div>
    </section>
  );
}

export function NetworkStatistics({ data, status }: { data?: BikeNetwork; status: NetworkStatus }) {
  const stations = data?.stations ?? [];
  const summary = lastKnownSummary(stations);
  const fresh = status === "fresh" && !data?.summary.staleStations;
  const distribution = [
    ...(["Available", "Limited", "Empty", "Full", "Unavailable", "Unknown"] as const).map(key => ({
      name: labels[key], color: colors[key], count: stations.filter(s => !s.isStale && s.availability === key).length,
    })),
    { name: "Desatualizadas", color: "#74827f", count: stations.filter(s => s.isStale).length },
  ].filter(item => item.count > 0);
  return (
    <section className="statistics-panel" aria-label="Estatísticas da rede">
      <header className="statistics-heading">
        <h2>Estatísticas da rede</h2>
        <p>{fresh ? "Leituras recentes" : "Últimas leituras"} · {summary.known}/{stations.length} estações com leitura</p>
      </header>
      <div className="stats-metrics">
        <Metric icon={<Bike size={19} />} label={fresh ? "Bicicletas" : "Bicicletas · última leitura"} value={summary.known ? summary.bikes : "—"} tone="green" />
        <Metric icon={<ParkingCircle size={19}/>} label={fresh ? "Vagas" : "Vagas · última leitura"} value={summary.known ? summary.docks : "—"} tone="blue" />
        <Metric icon={<MapPin size={19}/>} label="Estações operacionais" value={summary.known ? summary.operational + "/" + summary.known : "—"} tone="neutral" />
        <Metric icon={<CircleAlert size={19}/>} label="Estações sem bicicletas" value={summary.known ? summary.empty : "—"} tone="alert" />
      </div>
      <div className="stats-breakdown">
        <h3>Estado das estações</h3>
        {distribution.length ? <>
          <div className="stats-bar" aria-hidden>{distribution.map(item => <span key={item.name} style={{ background: item.color, flexGrow: item.count }} />)}</div>
          <ul>{distribution.map(item => (
            <li key={item.name}><i style={{ background: item.color }} aria-hidden />{item.name}<strong>{item.count}</strong></li>
          ))}</ul>
        </> : <p>Sem observações disponíveis.</p>}
        <p className="stats-note">Estado observado na última coleta. Estações desatualizadas aparecem separadamente; não é um histórico de viagens ou demanda.</p>
      </div>
      <details className="history-method">
        <summary>Como estes dados são calculados</summary>
        <p>Os totais de bicicletas e vagas consideram estações com leitura conhecida e operacionais na leitura. Uma estação desatualizada pode ter mudado desde a coleta. Nenhum valor foi estimado para estações sem leitura.</p>
      </details>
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
