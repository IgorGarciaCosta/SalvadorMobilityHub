import type { TrafficStatus } from "./trafficLayer";

const statusLabels: Record<TrafficStatus, string> = {
  loading: "Carregando trânsito…",
  active: "Trânsito em tempo real",
  error: "Trânsito temporariamente indisponível",
  outside: "Aproxime o mapa de Salvador",
};

// Colors are from TomTom's light flow tile style, relative to free-flow speed.
const flow = [
  ["#2ae57b", "Livre"],
  ["#ffc105", "Lento"],
  ["#fb2d09", "Intenso"],
  ["#ad0000", "Muito intenso"],
];

export function TrafficLegend({ status }: { status: TrafficStatus }) {
  return (
    <div className="traffic-legend" aria-label="Legenda de trânsito">
      <span role="status">{statusLabels[status]}</span>
      {status === "active" && (
        <div className="traffic-scale">
          {flow.map(([color, label]) => <span key={label}><i style={{ background: color }} />{label}</span>)}
        </div>
      )}
      <small>Fonte: <a href="https://www.tomtom.com/legal/en_gb/product-attributions/" target="_blank" rel="noreferrer">TomTom Traffic</a></small>
    </div>
  );
}
