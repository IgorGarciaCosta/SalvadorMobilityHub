import type { ReactNode } from "react";
import { Activity, Bike, CircleAlert, MapPin, ParkingCircle, RefreshCw, WifiOff } from "lucide-react";
import type { BikeNetwork } from "../features/bikes/types";
import { formatTime } from "../features/bikes/availability";

export function Topbar({ fresh, pending }: { fresh: boolean; pending: boolean }) {
  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand-mark"><Bike size={26} strokeWidth={2.2} aria-hidden /></div>
        <div>
          <span className="brand-name">Salvador<span>Mobility</span></span>
          <span className="brand-caption">INTELIGENCIA URBANA</span>
        </div>
      </div>
      <div className="header-meta">
        <span className="city"><MapPin size={16} /> Salvador, Bahia</span>
        <span className={"live-badge " + (fresh ? "on" : "off")} role="status">
          <i />{fresh ? "Dados recentes" : pending ? "Conectando" : "Dados não atualizados"}
        </span>
      </div>
    </header>
  );
}

interface OverviewProps {
  data?: BikeNetwork;
  isError: boolean;
  isFetching: boolean;
  onRefresh: () => void;
}

export function NetworkOverview({ data, isError, isFetching, onRefresh }: OverviewProps) {
  const summary = data?.summary;
  const noFreshData = !data || (data.summary.operationalStations === 0 && data.summary.staleStations > 0);
  return (
    <>
      <section className="intro">
        <div>
          <div className="eyebrow"><span className="section-dot" /> MOBILIDADE ATIVA / 01</div>
          <h1>Explore Salvador de bike.</h1>
          <p>Acompanhe bicicletas, vagas e a disponibilidade das estações da cidade.</p>
        </div>
        <div className="source-meta">
          <strong><Activity size={16} /> Rede Bike Salvador</strong>
          <span>Última atualização: {formatTime(data?.source.lastFeedUpdatedAt)}</span>
          <span>Coleta periódica; não é uma transmissão em tempo real.</span>
          <button className="refresh-button" disabled={isFetching} onClick={onRefresh}>
            <RefreshCw size={15} className={isFetching ? "spinning" : ""} />{" "}
            {isFetching ? "Atualizando..." : "Atualizar"}
          </button>
        </div>
      </section>
      {(isError || data?.isStale || (data && data.stations.length === 0)) && (
        <div className="notice" role="status">
          <WifiOff size={19} aria-hidden />
          <span>{isError
            ? "Não foi possível consultar a API. Os últimos dados carregados podem estar desatualizados."
            : data?.stations.length === 0
              ? "Aguardando a primeira coleta da rede de bicicletas."
              : "Os dados têm mais de cinco minutos ou a última coleta falhou. Exibindo a última informação recebida."}</span>
        </div>
      )}
      <section className="metrics" aria-label="Resumo da rede">
        <Metric icon={<Bike />} label="Bicicletas disponíveis" value={noFreshData ? "-" : summary?.bikes ?? "-"} tone="green" detail="Em estações operacionais" />
        <Metric icon={<ParkingCircle />} label="Vagas livres" value={noFreshData ? "-" : summary?.docks ?? "-"} tone="blue" detail="Para devolução" />
        <Metric icon={<MapPin />} label="Estações ativas" value={summary ? String(summary.operationalStations) + "/" + summary.stations : "-"} tone="neutral" detail="Na rede de Salvador" />
        <Metric icon={<CircleAlert />} label="Estações sem bikes" value={noFreshData ? "-" : summary?.empty ?? "-"} tone="orange" detail="Em estações operacionais" />
      </section>
    </>
  );
}

function Metric({ icon, label, value, tone, detail }: {
  icon: ReactNode; label: string; value: string | number; tone: string; detail: string;
}) {
  return (
    <article className={"metric " + tone}>
      <div className="metric-top"><span>{label}</span><div className="metric-icon">{icon}</div></div>
      <strong>{value}</strong><small>{detail}</small>
    </article>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <span><i className="section-dot" /> SalvadorMobilityHub · Projeto independente</span>
      <span>
        Dados:{" "}
        <a href="https://mobilitydatabase.org/feeds/gbfs/gbfs-bike_salvador" target="_blank" rel="noreferrer">Bike Salvador / GBFS</a>
        {" · "}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
        {" · horários de Salvador"}
      </span>
    </footer>
  );
}
