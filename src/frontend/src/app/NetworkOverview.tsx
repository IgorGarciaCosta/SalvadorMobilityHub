import type { ReactNode } from "react";
import { Activity, Bike, CircleAlert, MapPin, ParkingCircle, RefreshCw, WifiOff } from "lucide-react";
import type { BikeNetwork } from "../features/bikes/types";
import { formatTime } from "../features/bikes/availability";
import { networkStatus, lastKnownSummary, type NetworkStatus } from "../features/bikes/networkStatus";

export function Topbar({ status, pending }: { status: NetworkStatus; pending: boolean }) {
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
        <span className={"live-badge " + (status === "fresh" ? "on" : "off")} role="status">
          <i />{pending ? "Conectando" : status === "fresh" ? "Dados recentes" : status === "periodic" ? "Última coleta" : status === "overdue" ? "Coleta atrasada" : status === "failed" ? "Falha na coleta/API" : "Aguardando dados"}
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
  const status = networkStatus(data, isError);
  const summary = lastKnownSummary(data?.stations ?? []);
  const coverage = `${summary.known}/${data?.stations.length ?? 0} estações com leitura`;
  const fresh = status === "fresh" && !data?.summary.staleStations;
  const countLabel = fresh ? "Leituras recentes" : "Últimas leituras";
  const notice = isError
    ? "Não foi possível consultar a API. Os últimos dados carregados podem estar desatualizados."
    : status === "failed"
      ? "A última coleta falhou. As últimas leituras podem não refletir a disponibilidade atual."
      : status === "waiting"
        ? "Aguardando a primeira coleta da rede de bicicletas."
        : status === "overdue"
          ? "A fonte ou coleta está atrasada. Os dados exibidos são as últimas observações recebidas."
          : status === "periodic"
            ? "Dados coletados periodicamente, com mais de cinco minutos. A disponibilidade pode ter mudado."
            : null;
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
      {notice && (
        <div className="notice" role="status">
          <WifiOff size={19} aria-hidden /><span>{notice}</span>
        </div>
      )}
      <section className="metrics" aria-label="Resumo da rede">
        <Metric icon={<Bike />} label={fresh ? "Bicicletas disponíveis" : "Bicicletas na última leitura"} value={summary.known ? summary.bikes : "-"} tone="green" detail={countLabel + " · " + coverage} />
        <Metric icon={<ParkingCircle />} label={fresh ? "Vagas livres" : "Vagas na última leitura"} value={summary.known ? summary.docks : "-"} tone="blue" detail={countLabel + " · " + coverage} />
        <Metric icon={<MapPin />} label="Estações operacionais" value={summary.known ? summary.operational + "/" + summary.known : "-"} tone="neutral" detail={countLabel + " · " + coverage} />
        <Metric icon={<CircleAlert />} label="Estações sem bikes" value={summary.known ? summary.empty : "-"} tone="orange" detail={countLabel + " · " + coverage} />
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
