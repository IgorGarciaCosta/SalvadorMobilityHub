import { Bike, MapPin, ParkingCircle, X } from "lucide-react";
import type { Station } from "./types";
import { formatDistance } from "./proximity";
import { formatTime, stationColor, stationLabel } from "./availability";

interface ListProps {
  stations: Station[];
  selectedId?: string;
  distances?: ReadonlyMap<string, number>;
  onSelect: (id: string) => void;
}

export function StationList({ stations, selectedId, distances, onSelect }: ListProps) {
  return (
    <div className="station-list" aria-label="Lista de estações">
      {stations.length === 0 && (
        <p className="empty-list">Nenhuma estação corresponde aos filtros.</p>
      )}
      {stations.map((station, index) => (
        <button
          key={station.id}
          className={
            "station-row" + (station.id === selectedId ? " selected" : "")
          }
          onClick={() => onSelect(station.id)}
          aria-pressed={station.id === selectedId}
        >
          <span
            className="station-indicator"
            style={{ background: stationColor(station) }}
          />
          <span className="station-row-info">
            <strong>{station.name}</strong>
            <small>{stationLabel(station)}</small>
            {station.isStale && (
              <small>Última leitura: {formatTime(station.reportedAt)}</small>
            )}
            {distances?.has(station.id) && (
              <small className="station-distance">
                {formatDistance(distances.get(station.id)!)}
                {index === 0 ? " · Mais próxima" : ""}
              </small>
            )}
          </span>
          <span className="station-counts">
            <span title="Bicicletas">
              <Bike size={17} aria-hidden />
              {station.bikes ?? "—"}
            </span>
            <span title="Vagas">
              <ParkingCircle size={16} aria-hidden />
              {station.docks ?? "—"}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

export function StationDetail({
  station,
  distance,
  onClose,
}: {
  station: Station;
  distance?: number;
  onClose: () => void;
}) {
  return (
    <article className="station-detail" aria-label="Detalhes da estação">
      <div className="detail-header">
        <span className="eyebrow">ESTAÇÃO {station.id}</span>
        <button
          className="icon-button"
          aria-label="Fechar detalhes"
          onClick={onClose}
        >
          <X size={19} />
        </button>
      </div>
      <h2>{station.name}</h2>
      <p className="address">
        <MapPin size={16} aria-hidden />
        {station.address || "Salvador, BA"}
      </p>
      {distance !== undefined && (
        <p className="station-distance">{formatDistance(distance)} em linha reta</p>
      )}
      <div className="status-label">
        <i style={{ background: stationColor(station) }} />
        {stationLabel(station)}
      </div>
      <div className="detail-metrics">
        <div>
          <Bike size={19} aria-hidden />
          <strong>{station.bikes ?? "—"}</strong>
          <small>Bicicletas</small>
        </div>
        <div>
          <ParkingCircle size={19} aria-hidden />
          <strong>{station.docks ?? "—"}</strong>
          <small>Vagas</small>
        </div>
      </div>
      <div className="detail-footer">
        <span>Capacidade: {station.capacity}</span>
        <span>Atualização: {formatTime(station.reportedAt)}</span>
      </div>
      <button className="refresh-button history-link" type="button" onClick={() => {
        const history = document.getElementById("station-history");
        history?.scrollIntoView({ block: "start", behavior: "smooth" });
        history?.focus({ preventScroll: true });
      }}>Ver histórico</button>
      {station.isRenting === false && (
        <small className="detail-warning">
          Retirada temporariamente indisponível.
        </small>
      )}
      {station.isReturning === false && (
        <small className="detail-warning">
          Devolução temporariamente indisponível.
        </small>
      )}
    </article>
  );
}
