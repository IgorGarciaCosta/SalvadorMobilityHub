import { useMemo } from "react";
import { RefreshCw } from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import {
  formatHistoryTime, formatHistoryValue, historyPeriods, historySlots, historySummary,
  type HistoryPeriod,
} from "./history";
import { useStationHistory, type HistorySelection } from "./useStationHistory";
import type { Station, StationHistory } from "./types";

const hourTick = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Bahia", hour: "2-digit", minute: "2-digit",
});
const dayTick = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Bahia", day: "2-digit", month: "2-digit",
});

export function StationHistoryPanel({ station, selection, onSelectionChange }: {
  station: Station;
  selection: HistorySelection;
  onSelectionChange: (selection: HistorySelection) => void;
}) {
  const history = useStationHistory(station.id, selection, onSelectionChange);
  return (
    <section className="history-panel" id="station-history" aria-label="Histórico da estação" tabIndex={-1}>
      <div className="history-header">
        <h2>{station.name}</h2>
        <div className="history-controls">
          <div className="filters" aria-label="Período do histórico">
            {historyPeriods.map(period => (
              <button key={period.id} type="button" aria-pressed={history.period === period.id}
                className={history.period === period.id ? "active" : ""}
                onClick={() => history.setPeriod(period.id)}>{period.label}</button>
            ))}
          </div>
          <button type="button" className="refresh-button history-refresh" disabled={history.isFetching}
            onClick={history.refresh} aria-label="Atualizar histórico" title="Atualizar histórico">
            <RefreshCw size={17} className={history.isFetching ? "spinning" : ""} aria-hidden />
          </button>
        </div>
      </div>
      {history.isPending ? (
        <div className="history-state" role="status">Carregando histórico...</div>
      ) : history.isError ? (
        <div className="history-state" role="alert">
          <p>Não foi possível carregar o histórico desta estação.</p>
          <button className="refresh-button" onClick={history.refresh}>Tentar novamente</button>
        </div>
      ) : history.data ? <HistoryBody data={history.data} period={history.period} /> : null}
    </section>
  );
}

function HistoryBody({ data, period }: { data: StationHistory; period: HistoryPeriod }) {
  const slots = useMemo(() => historySlots(data), [data]);
  const hasData = data.totalSamples > 0;
  const daily = data.intervalMinutes === 1440;
  const unit = daily ? "dias" : "h";
  return (
    <>
      <p className="history-sampling">
        Média por {daily ? "dia" : "hora"} · {data.observedBuckets}/{data.expectedBuckets} {unit} com dados
      </p>
      {hasData ? (
        <>
          <div className="history-chart" aria-label="Gráfico histórico de bicicletas e vagas">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={slots} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}
                barGap={0} barCategoryGap="20%" accessibilityLayer>
                <CartesianGrid stroke="#e2e8e2" vertical={false} />
                <XAxis dataKey="timestamp" tickFormatter={(value: number) =>
                  (period === "24h" ? hourTick : dayTick).format(value)}
                  tick={{ fontSize: 11, fill: "#677d75" }} minTickGap={28} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} domain={[0, "auto"]} width={28} tickCount={4}
                  tick={{ fontSize: 11, fill: "#677d75" }} tickLine={false} axisLine={false} />
                <Tooltip labelFormatter={(label) => formatHistoryTime(Number(label), daily)}
                  formatter={(value) => typeof value === "number" ? formatHistoryValue(value) : "Sem amostra"}
                  filterNull={false} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="bikes" name="Bicicletas" fill="#16846c" radius={[2, 2, 0, 0]}
                  isAnimationActive={false} />
                <Bar dataKey="docks" name="Vagas livres" fill="#356aa6" radius={[2, 2, 0, 0]}
                  isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          {data.observedBuckets < data.expectedBuckets && <p className="history-note">Lacunas = sem coleta.</p>}
        </>
      ) : <p className="history-state" role="status">Ainda não há observações neste período. As próximas coletas aparecerão aqui.</p>}
      <HistoryDetails data={data} slots={slots} />
    </>
  );
}

function HistoryDetails({ data, slots }: { data: StationHistory; slots: ReturnType<typeof historySlots> }) {
  const summary = useMemo(() => historySummary(data), [data]);
  const daily = data.intervalMinutes === 1440;
  const coverage = (summary.coverage * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  return (
    <details className="history-method history-summary">
      <summary>Detalhes do histórico</summary>
      <p className="history-range">
        {formatHistoryTime(data.from)} até {formatHistoryTime(data.to)} · horário de Salvador · {daily ? "intervalos diários" : "intervalos de 1 hora"}
      </p>
      <div className="history-coverage">
        <strong>{data.observedBuckets}/{data.expectedBuckets} intervalos com amostras ({coverage}%)</strong>
        <span>{data.totalSamples} {data.totalSamples === 1 ? "amostra" : "amostras"} coletadas. A cobertura conta intervalos observados, não o tempo de disponibilidade.</span>
        <progress max={data.expectedBuckets} value={data.observedBuckets} aria-label="Intervalos com observações" />
      </div>
      {data.totalSamples > 0 && <>
        <div className="history-metrics">
          <HistoryMetric name="Bicicletas · média / pico" value={`${formatHistoryValue(summary.averageBikes)} / ${formatHistoryValue(summary.maxBikes)}`}
            detail={`Mín. observado: ${formatHistoryValue(summary.minBikes)} · Pico: ${summary.bikePeakAt ? formatHistoryTime(summary.bikePeakAt, daily) : "-"}`} />
          <HistoryMetric name="Vagas · média / pico" value={`${formatHistoryValue(summary.averageDocks)} / ${formatHistoryValue(summary.maxDocks)}`}
            detail={`Mín. observado: ${formatHistoryValue(summary.minDocks)} · Pico: ${summary.dockPeakAt ? formatHistoryTime(summary.dockPeakAt, daily) : "-"}`} />
          <HistoryMetric name="Amostras sem bicicletas" value={String(summary.emptySamples)} detail={`De ${data.totalSamples} amostras`} />
          <HistoryMetric name="Amostras sem vagas" value={String(summary.fullSamples)} detail={`De ${data.totalSamples} amostras`} />
        </div>
        <h3 className="history-details-title">Dados por intervalo</h3>
        <div className="history-table history-table-scroll" tabIndex={0} aria-label="Dados por intervalo">
          <table>
            <caption className="visually-hidden">Observações por intervalo (horário de Salvador)</caption>
            <thead><tr><th scope="col">Intervalo</th><th scope="col">Bikes (média)</th><th scope="col">Vagas (média)</th><th scope="col">Amostras</th></tr></thead>
            <tbody>{slots.map(row => <tr key={row.timestamp}>
              <th scope="row">{formatHistoryTime(row.timestamp, daily)}</th>
              <td>{formatHistoryValue(row.bikes)}</td><td>{formatHistoryValue(row.docks)}</td><td>{row.samples}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </>}
      <h3 className="history-details-title">Como os dados são calculados</h3>
      <p>Médias ponderadas pelo número de amostras; picos são máximos observados, com horário de início do intervalo (em empate, o mais antigo). As últimas horas ou dias podem estar incompletos. Os registros não medem viagens, retiradas, devoluções ou demanda real.</p>
    </details>
  );
}

function HistoryMetric({ name, value, detail }: { name: string; value: string; detail: string }) {
  return (
    <article className="history-metric">
      <span>{name}</span><strong>{value}</strong><small>{detail}</small>
    </article>
  );
}
