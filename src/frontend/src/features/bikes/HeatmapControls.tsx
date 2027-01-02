import { Bike, ParkingSquare } from "lucide-react";
import { completedHours, hourLabel, type HeatmapMode } from "./heatmap";

export function HeatmapControls({ mode, onMode, hour, onHour, asOf, observed, positive, pending, error }: {
  mode: HeatmapMode;
  onMode: (mode: HeatmapMode) => void;
  hour: string;
  onHour: (hour: string) => void;
  asOf: number;
  observed: number;
  positive: number;
  pending: boolean;
  error: boolean;
}) {
  return (
    <section className="heatmap-controls" aria-label="Mapa de calor da disponibilidade">
      <strong>Mapa de calor</strong>
      <div className="heatmap-modes" role="group" aria-label="Tipo de disponibilidade">
        <button type="button" aria-pressed={mode === "bikes"} onClick={() => onMode("bikes")}><Bike size={15} aria-hidden /> Bicicletas</button>
        <button type="button" aria-pressed={mode === "docks"} onClick={() => onMode("docks")}><ParkingSquare size={15} aria-hidden /> Vagas</button>
      </div>
      <label className="heatmap-period">
        <span>Horário (Salvador)</span>
        <select value={hour} onChange={event => onHour(event.target.value)} aria-label="Horário do mapa de calor">
          <option value="now">Agora</option>
          {completedHours(asOf).map(value => <option key={value} value={value}>{hourLabel(value)}</option>)}
        </select>
      </label>
      <div className="heatmap-scale" aria-label="Escala de concentração relativa">
        <i data-mode={mode} aria-hidden />
        <div><span>Menor</span><span>Maior</span></div>
      </div>
      <small role="status">{error ? "Não foi possível carregar o histórico." :
        pending ? "Carregando histórico..." :
        observed === 0 ? "Sem leituras válidas neste período." :
        positive === 0 ? "Nenhuma disponibilidade nas estações com leitura." :
        (hour === "now" ? "Disponibilidade atual" : "Média das leituras na hora") + " · " + observed + (observed === 1 ? " estação" : " estações")}</small>
      <small>Toda a rede · não representa viagens.</small>
    </section>
  );
}
