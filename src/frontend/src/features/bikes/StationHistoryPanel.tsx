import { useMemo } from "react";
import { RefreshCw } from "lucide-react";
import {
  CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import {
  formatHistoryTime, formatHistoryValue, historyPeriods, historySlots, historySummary,
} from "./history";
import { useStationHistory, type HistorySelection } from "./useStationHistory";
import type { Station, StationHistory } from "./types";

export function StationHistoryPanel({ station, selection, onSelectionChange }: {
  station: Station;
  selection: HistorySelection;
  onSelectionChange: (selection: HistorySelection) => void;
}) {
  const history = useStationHistory(station.id, selection, onSelectionChange);
  return (
    <section className="history-panel" id="station-history" aria-label="Histórico da estação" tabIndex={-1}>
      <div className="history-header">
        <div>
          <h2>{station.name}</h2>

        </div>
        <div className="history-controls">
          <div className="filters" aria-label="Período do histórico">
            {historyPeriods.map(period => (
              <button key={period.id} type="button" aria-pressed={history.period === period.id}
                className={history.period === period.id ? "active" : ""}
                onClick={() => history.setPeriod(period.id)}>{period.label}</button>
            ))}
          </div>
          <button type="button" className="refresh-button" disabled={history.isFetching} onClick={history.refresh}>
            <RefreshCw size={15} className={history.isFetching ? "spinning" : ""} aria-hidden />
            Atualizar histórico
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
      ) : history.data ? <HistoryBody data={history.data} /> : null}
    </section>
  );
}

function HistoryBody({ data }: { data: StationHistory }) {
  const slots = useMemo(() => historySlots(data), [data]);
  const summary = useMemo(() => historySummary(data), [data]);
  const daily = data.intervalMinutes === 1440;
  const hasData = data.totalSamples > 0;
  const coverage = (summary.coverage * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  return (
    <>
      <p className="history-range">
        {formatHistoryTime(data.from)} até {formatHistoryTime(data.to)} · horário de Salvador · {daily ? "intervalos diários" : "intervalos de 1 hora"}
      </p>
      <p className="history-sampling">{data.observedBuckets}/{data.expectedBuckets} intervalos com amostras ({coverage}%) · {data.totalSamples} amostras</p>
      {hasData ? (
        <>
          <div className="history-chart" aria-label="Gráfico histórico de bicicletas e vagas">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart data={slots} margin={{ top: 12, right: 14, bottom: 4, left: 0 }} accessibilityLayer>
                <CartesianGrid stroke="#dce5df" strokeDasharray="3 4" />
                <XAxis dataKey="timestamp" tickFormatter={(value: number) => formatHistoryTime(value, daily)}
                  tick={{ fontSize: 11, fill: "#677d75" }} minTickGap={36} />
                <YAxis allowDecimals={false} domain={[0, "auto"]} width={30} tick={{ fontSize: 11, fill: "#677d75" }} />
                <Tooltip
                  labelFormatter={(label) => formatHistoryTime(Number(label), daily)}
                  formatter={(value) => typeof value === "number" ? formatHistoryValue(value) : "Sem amostra"}
                  filterNull={false} />
                <Legend wrapperStyle={{ fontSize: 13 }} />
                <Line type="linear" dataKey="bikes" name="Bicicletas (média)" stroke="#16846c" strokeWidth={2.5}
                  connectNulls={false} dot={{ r: 2 }} activeDot={{ r: 5 }} isAnimationActive={false} />
                <Line type="linear" dataKey="docks" name="Vagas (média)" stroke="#356aa6" strokeWidth={2.5}
                  strokeDasharray="5 3" connectNulls={false} dot={{ r: 2 }} activeDot={{ r: 5 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <details className="history-method history-summary">
            <summary>Resumo e cobertura</summary>
      <div className="history-coverage">
        <strong>{data.observedBuckets}/{data.expectedBuckets} intervalos com amostras ({coverage}%)</strong>
        <span>{data.totalSamples} {data.totalSamples === 1 ? "amostra" : "amostras"} coletadas. A cobertura conta intervalos observados, não o tempo de disponibilidade.</span>
        <progress max={data.expectedBuckets} value={data.observedBuckets} aria-label="Intervalos com observações" />
      </div>
          <div className="history-metrics">
            <HistoryMetric name="Bicicletas · média / pico" value={`${formatHistoryValue(summary.averageBikes)} / ${formatHistoryValue(summary.maxBikes)}`} detail={`Mín. observado: ${formatHistoryValue(summary.minBikes)} · Pico: ${summary.bikePeakAt ? formatHistoryTime(summary.bikePeakAt, daily) : "—"}`} />
            <HistoryMetric name="Vagas · média / pico" value={`${formatHistoryValue(summary.averageDocks)} / ${formatHistoryValue(summary.maxDocks)}`} detail={`Mín. observado: ${formatHistoryValue(summary.minDocks)} · Pico: ${summary.dockPeakAt ? formatHistoryTime(summary.dockPeakAt, daily) : "—"}`} />
            <HistoryMetric name="Amostras sem bicicletas" value={String(summary.emptySamples)} detail={`De ${data.totalSamples} amostras`} />
            <HistoryMetric name="Amostras sem vagas" value={String(summary.fullSamples)} detail={`De ${data.totalSamples} amostras`} />
          </div>
          </details>
          <p className="history-note">Espaços sem pontos = intervalos sem amostras.</p>
          <details className="history-table">
            <summary>Ver dados do gráfico em tabela</summary>
            <div className="history-table-scroll">
              <table>
                <caption>Observações por intervalo (horário de Salvador)</caption>
                <thead><tr><th scope="col">Intervalo</th><th scope="col">Bikes (média)</th><th scope="col">Vagas (média)</th><th scope="col">Amostras</th></tr></thead>
                <tbody>{slots.map(row => <tr key={row.timestamp}>
                  <th scope="row">{formatHistoryTime(row.timestamp, daily)}</th>
                  <td>{formatHistoryValue(row.bikes)}</td><td>{formatHistoryValue(row.docks)}</td><td>{row.samples}</td>
                </tr>)}</tbody>
              </table>
            </div>
          </details>
        </>
      ) : <p className="history-state" role="status">Ainda não há observações neste período. As próximas coletas aparecerão aqui.</p>}
      <details className="history-method">
        <summary>Como estes dados são calculados</summary>
        <p>Médias ponderadas pelo número de amostras; picos são máximos observados, com horário de início do intervalo (em empate, o mais antigo). A cobertura mede intervalos observados, não tempo de disponibilidade. As últimas horas ou dias podem estar incompletos. Os registros não medem viagens, retiradas, devoluções ou demanda real.</p>
      </details>
    </>
  );
}

function HistoryMetric({ name, value, detail }: { name: string; value: string; detail: string }) {
  return (
    <article className="history-metric">
      <span>{name}</span><strong>{value}</strong><small>{detail}</small>
    </article>
  );
}
