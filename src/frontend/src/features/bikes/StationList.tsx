import { Bike, MapPin, ParkingCircle, X } from "lucide-react";
import type { Station } from "./types";
import { formatTime, stationColor, stationLabel } from "./availability";

interface ListProps {
  stations: Station[];
  selectedId?: string;
  onSelect: (id: string) => void;
}

export function StationList({ stations, selectedId, onSelect }: ListProps) {
  return (
    <div className="station-list" aria-label="Lista de estações">
      {stations.length === 0 && (
        <p className="empty-list">Nenhuma estação corresponde aos filtros.</p>
      )}
      {stations.map((station) => (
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
  onClose,
}: {
  station: Station;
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
