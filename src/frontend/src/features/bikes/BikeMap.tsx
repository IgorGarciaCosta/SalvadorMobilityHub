import { useEffect, useRef, useState } from "react";
import maplibregl, {
  type GeoJSONSource,
  type Map as MapLibreMap,
  type StyleSpecification,
} from "maplibre-gl";
import type { FeatureCollection, Point } from "geojson";
import "maplibre-gl/dist/maplibre-gl.css";
import { colors, stationColor } from "./availability";
import type { Station } from "./types";
import type { UserLocation } from "./proximity";

const empty: FeatureCollection<Point> = {
  type: "FeatureCollection",
  features: [],
};
const defaultStyle: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>',
    },
  },
  layers: [
    {
      id: "basemap",
      type: "raster",
      source: "osm",
      paint: { "raster-saturation": -0.30, "raster-contrast": -0.02 },
    },
  ],
};

function geoJson(stations: Station[]): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: stations.map((station) => ({
      type: "Feature",
      id: station.id,
      geometry: {
        type: "Point",
        coordinates: [station.longitude, station.latitude],
      },
      properties: { stationId: station.id, color: stationColor(station) },
    })),
  };
}

interface Props {
  stations: Station[];
  location: UserLocation | null;
  selected: Station | undefined;
  onSelect: (id: string) => void;
}

export function BikeMap({ stations, selected, onSelect, location }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const onSelectRef = useRef(onSelect);
  const [ready, setReady] = useState(false);
  const [mapError, setMapError] = useState(false);
  const fitted = useRef(false);
  const selectedId = selected?.id,
    selectedLongitude = selected?.longitude,
    selectedLatitude = selected?.latitude;

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (!host.current) return;
    let map: MapLibreMap;
    try {
      map = new maplibregl.Map({
        container: host.current,
        style: import.meta.env.VITE_MAP_STYLE_URL || defaultStyle,
        center: [-38.492, -12.981],
        zoom: 11.1,
        minZoom: 8,
        maxZoom: 18,
        attributionControl: { compact: true },
      });
    } catch {
      setMapError(true);
      return;
    }
    mapRef.current = map;
    map.addControl(
      new maplibregl.NavigationControl({ showCompass: false }),
      "top-right",
    );
    map.on("load", () => {
      map.addSource("stations", { type: "geojson", data: empty });
      map.addLayer({
        id: "station-halo",
        type: "circle",
        source: "stations",
        paint: {
          "circle-radius": 13,
          "circle-color": ["get", "color"],
          "circle-opacity": 0.18,
        },
      });
      map.addLayer({
        id: "station-dot",
        type: "circle",
        source: "stations",
        paint: {
          "circle-radius": 8,
          "circle-color": ["get", "color"],
          "circle-stroke-width": 2,
          "circle-stroke-color": "#fff",
        },
      });
      map.addLayer({
        id: "selected-station",
        type: "circle",
        source: "stations",
        filter: ["==", ["get", "stationId"], ""],
        paint: {
          "circle-radius": 14,
          "circle-color": "#fff",
          "circle-opacity": 0,
          "circle-stroke-width": 3,
          "circle-stroke-color": "#102e2b",
        },
      });
      map.on("click", "station-dot", (e) => {
        const id = e.features?.[0]?.properties?.stationId;
        if (typeof id === "string") onSelectRef.current(id);
      });
      map.on("mouseenter", "station-dot", () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", "station-dot", () => {
        map.getCanvas().style.cursor = "";
      });
      map.addSource("user-location", { type: "geojson", data: empty });
      map.addLayer({
        id: "user-location-halo",
        type: "circle",
        source: "user-location",
        paint: {
          "circle-radius": 16,
          "circle-color": "#2276d7",
          "circle-opacity": 0.2,
        },
      });
      map.addLayer({
        id: "user-location-dot",
        type: "circle",
        source: "user-location",
        paint: {
          "circle-radius": 8,
          "circle-color": "#2276d7",
          "circle-stroke-width": 3,
          "circle-stroke-color": "#fff",
        },
      });
      setReady(true);
    });
    const observer = new ResizeObserver(() => map.resize());
    observer.observe(host.current);
    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      fitted.current = false;
      setReady(false);
    };
  }, []);

  useEffect(() => {
    if (!ready || !mapRef.current) return;
    const map = mapRef.current;
    (map.getSource("stations") as GeoJSONSource).setData(geoJson(stations));
    if (!fitted.current && stations.length > 0 && !location) {
      const bounds = new maplibregl.LngLatBounds();
      stations.forEach((station) =>
        bounds.extend([station.longitude, station.latitude]),
      );
      map.fitBounds(bounds, { padding: 48, maxZoom: 13, duration: 0 });
      fitted.current = true;
    }
  }, [stations, ready, location]);

  useEffect(() => {
    if (!ready || !mapRef.current) return;
    mapRef.current.setFilter("selected-station", [
      "==",
      ["get", "stationId"],
      selectedId ?? "",
    ]);
    if (selectedLongitude !== undefined && selectedLatitude !== undefined)
      mapRef.current.easeTo({
        center: [selectedLongitude, selectedLatitude],
        zoom: Math.max(mapRef.current.getZoom(), 14),
        duration: 550,
      });
  }, [selectedId, selectedLatitude, selectedLongitude, ready]);

  useEffect(() => {
    if (!ready || !mapRef.current) return;
    const map = mapRef.current;
    const source = map.getSource("user-location") as GeoJSONSource;
    if (!location) {
      source.setData(empty);
      return;
    }
    const coordinates = [location.longitude, location.latitude] as [number, number];
    source.setData({
      type: "FeatureCollection",
      features: [{
        type: "Feature",
        geometry: { type: "Point", coordinates },
        properties: {},
      }],
    });
    fitted.current = true;
    map.easeTo({ center: coordinates, zoom: Math.max(map.getZoom(), 14), duration: 550 });
  }, [location, ready]);

  function fitStations() {
    if (!mapRef.current || stations.length === 0) return;
    const bounds = new maplibregl.LngLatBounds();
    stations.forEach((station) =>
      bounds.extend([station.longitude, station.latitude]),
    );
    mapRef.current.fitBounds(bounds, {
      padding: 48,
      maxZoom: 13,
      duration: 400,
    });
  }

  return (
    <div className="map-frame">
      <div
        ref={host}
        className="map-host"
        aria-label="Mapa das estações Bike Salvador"
      />
      {mapError && (
        <div className="map-fallback" role="status">
          Mapa indisponível neste dispositivo. A lista de estações continua
          acessível.
        </div>
      )}
      {!mapError && !ready && (
        <div className="map-fallback" role="status">
          Carregando mapa…
        </div>
      )}
      {ready && stations.length > 0 && (
        <button className="fit-map-button" onClick={fitStations}>
          Enquadrar estações
        </button>
      )}
      <div className="map-legend" aria-label="Legenda do mapa">
        {location && <span><i style={{ background: "#2276d7" }} />Você</span>}
        {[
          ["Available", "Disponível"],
          ["Limited", "Poucos"],
          ["Empty", "Sem bikes"],
          ["Full", "Sem vagas"],
          ["Unknown", "Desatualizada"],
        ].map(([state, label]) => {
          const color = colors[state as keyof typeof colors];
          return (
            <span key={state}>
              <i style={{ background: color }} />
              {label}
            </span>
          );
        })}
      </div>
    </div>
  );
}
