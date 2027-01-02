import { ChevronDown, ChevronUp, LocateFixed, Maximize, RefreshCw, TrafficCone, Flame } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import maplibregl, {
  type GeoJSONSource,
  type Marker,
  type Map as MapLibreMap,
  type StyleSpecification,
} from "maplibre-gl";
import type { FeatureCollection, Point } from "geojson";
import "maplibre-gl/dist/maplibre-gl.css";
import { colors, stationColor } from "./availability";
import type { Station } from "./types";
import type { UserLocation } from "./proximity";
import { attachTrafficLayer, type TrafficStatus } from "../traffic/trafficLayer";
import { TrafficLegend } from "../traffic/TrafficLegend";
import { useQuery } from "@tanstack/react-query";
import { fetchHeatmapHistory } from "./api";
import { heatmapData, liveHeatmapPoints, historicalHeatmapPoints, type HeatmapMode } from "./heatmap";
import { addHeatmapLayer, updateHeatmapLayer } from "./heatmapLayer";
import { HeatmapControls } from "./HeatmapControls";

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
  allStations: Station[];
  location: UserLocation | null;
  selected: Station | undefined;
  onSelect: (id: string) => void;
  onLocate: () => void;
  locating: boolean;
  onRefresh: () => void;
  isFetching: boolean;
}

export function BikeMap({ stations, allStations, selected, onSelect, location, onLocate, locating, onRefresh, isFetching }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const onSelectRef = useRef(onSelect);
  const [ready, setReady] = useState(false);
  const [mapError, setMapError] = useState(false);
  const [legendExpanded, setLegendExpanded] = useState(false);
  const [trafficEnabled, setTrafficEnabled] = useState(false);
  const [heatmapEnabled, setHeatmapEnabled] = useState(false);
  const [heatmapMode, setHeatmapMode] = useState<HeatmapMode>("bikes");
  const [heatmapHour, setHeatmapHour] = useState("now");
  const [heatmapAsOf, setHeatmapAsOf] = useState(Date.now);
  const history = useQuery({
    queryKey: ["availability-heatmap", heatmapHour],
    queryFn: ({ signal }) => fetchHeatmapHistory(heatmapHour, signal),
    enabled: heatmapEnabled && heatmapHour !== "now",
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const heatmap = useMemo(() => heatmapData(heatmapHour === "now"
    ? liveHeatmapPoints(allStations, heatmapMode)
    : history.isError || !history.data ? [] : historicalHeatmapPoints(history.data.stations, heatmapMode)),
    [allStations, heatmapMode, heatmapHour, history.data, history.isError]);
  const [trafficStatus, setTrafficStatus] = useState<TrafficStatus>("loading");
  const trafficCleanup = useRef<(() => void) | null>(null);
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
    const clusterMarkers = new Map<number, Marker>();
    // DOM cluster buttons avoid font/glyph dependencies and are keyboard accessible.
    function updateClusters() {
      if (!map.getSource("stations") || !map.isSourceLoaded("stations")) return;
      const visible = new Set<number>();
      const source = map.getSource("stations") as GeoJSONSource;
      for (const feature of map.querySourceFeatures("stations")) {
        const info = feature.properties;
        if (!info?.cluster || typeof info.cluster_id !== "number" || feature.geometry.type !== "Point") continue;
        const coordinates = feature.geometry.coordinates as [number, number];
        if (!map.getBounds().contains(coordinates)) continue;
        const id = info.cluster_id;
        visible.add(id);
        const existing = clusterMarkers.get(id);
        if (existing) {
          const previous = existing.getLngLat();
          if (previous.lng !== coordinates[0] || previous.lat !== coordinates[1]) existing.setLngLat(coordinates);
          const element = existing.getElement();
          if (element.textContent !== String(info.point_count)) {
            element.textContent = String(info.point_count);
            element.setAttribute("aria-label", `Ampliar grupo de ${info.point_count} estações`);
            element.title = `${info.point_count} estações`;
          }
          continue;
        }
        const button = document.createElement("button");
        button.type = "button";
        button.className = "cluster-marker";
        button.textContent = String(info.point_count);
        button.setAttribute("aria-label", `Ampliar grupo de ${info.point_count} estações`);
        button.title = `${info.point_count} estações`;
        button.addEventListener("click", event => {
          event.stopPropagation();
          void source.getClusterExpansionZoom(id).then(zoom => {
            if (mapRef.current === map) map.easeTo({ center: clusterMarkers.get(id)?.getLngLat() ?? coordinates, zoom, duration: 400 });
          }).catch(() => { /* Source can refresh while a group is being opened. */ });
        });
        clusterMarkers.set(id, new maplibregl.Marker({ element: button }).setLngLat(coordinates).addTo(map));
      }
      for (const [id, marker] of clusterMarkers) {
        if (!visible.has(id)) { marker.remove(); clusterMarkers.delete(id); }
      }
    }

    map.on("render", updateClusters);
    map.on("load", () => {
      addHeatmapLayer(map);
      map.addSource("stations", { type: "geojson", data: empty, cluster: true, clusterRadius: 44, clusterMaxZoom: 12 });
      map.addLayer({
        id: "station-dot",
        type: "circle",
        source: "stations",
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-radius": 7,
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
          "circle-radius": 7,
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
      trafficCleanup.current?.();
      trafficCleanup.current = null;
      observer.disconnect();
      map.off("render", updateClusters);
      clusterMarkers.forEach(marker => marker.remove());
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

  useEffect(() => {
    if (!ready || !trafficEnabled || !mapRef.current) return;
    trafficCleanup.current = attachTrafficLayer(mapRef.current, setTrafficStatus);
    return () => {
      trafficCleanup.current?.();
      trafficCleanup.current = null;
    };
  }, [ready, trafficEnabled]);

  useEffect(() => {
    if (!ready || !mapRef.current) return;
    updateHeatmapLayer(mapRef.current, heatmapEnabled, heatmapMode, heatmap.data);
    mapRef.current.setPaintProperty("station-dot", "circle-opacity", heatmapEnabled ? 0.45 : 1);
    mapRef.current.setPaintProperty("station-dot", "circle-stroke-opacity", heatmapEnabled ? 0.45 : 1);
  }, [ready, heatmapEnabled, heatmapMode, heatmap.data]);

  function toggleHeatmap() {
    if (!heatmapEnabled) {
      setTrafficEnabled(false);
      setHeatmapHour("now");
      setHeatmapAsOf(Date.now());
    }
    setHeatmapEnabled(value => !value);
  }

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
    <div className={"map-frame" + (heatmapEnabled ? " heatmap-active" : "")}>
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
      <div className="map-tools" aria-label="Controles do mapa">
        <button type="button" className="map-tool" title="Minha localização" aria-label="Minha localização" disabled={locating} onClick={onLocate}>
          <LocateFixed size={20} aria-hidden />
        </button>
        <button type="button" className="map-tool" title="Atualizar" aria-label="Atualizar" disabled={isFetching} onClick={onRefresh}>
          <RefreshCw size={19} className={isFetching ? "spinning" : ""} aria-hidden />
        </button>
        {ready && stations.length > 0 && (
          <button type="button" className="map-tool fit-map-button" title="Enquadrar estações" aria-label="Enquadrar estações" onClick={fitStations}>
            <Maximize size={19} aria-hidden />
          </button>
        )}
        {ready && (
          <button type="button" className="map-tool traffic-toggle" title="Trânsito" aria-label="Trânsito"
            aria-pressed={trafficEnabled} onClick={() => { setHeatmapEnabled(false); setTrafficStatus("loading"); setTrafficEnabled(value => !value); }}>
            <TrafficCone size={19} aria-hidden />
          </button>
        )}
        {ready && (
          <button type="button" className="map-tool heatmap-toggle" title="Mapa de calor" aria-label="Mapa de calor"
            aria-pressed={heatmapEnabled} onClick={toggleHeatmap}>
            <Flame size={19} aria-hidden />
          </button>
        )}
      </div>
      {heatmapEnabled && <HeatmapControls mode={heatmapMode} onMode={setHeatmapMode} hour={heatmapHour}
        onHour={setHeatmapHour} asOf={heatmapAsOf} observed={heatmap.observed} positive={heatmap.positive}
        pending={heatmapHour !== "now" && history.isPending} error={heatmapHour !== "now" && history.isError} />}
      {trafficEnabled && <TrafficLegend status={trafficStatus} />}
      <div className="map-legend">
        {legendExpanded && (
          <div className="legend-items" id="map-legend-items" aria-label="Legenda do mapa">
            {[
              ["Available", "Disponível"],
              ["Limited", "Poucas bicicletas ou vagas"],
              ["Empty", "Sem bicicletas"],
              ["Full", "Sem vagas"],
              ["Unknown", "Desatualizada ou sem leitura"],
            ].map(([state, label]) => (
              <span key={state}><i style={{ background: colors[state as keyof typeof colors] }} />{label}</span>
            ))}
          </div>
        )}
        <div className="legend-controls">
          <button type="button" className="legend-toggle" aria-expanded={legendExpanded} aria-controls="map-legend-items" onClick={() => setLegendExpanded(value => !value)}>
            {legendExpanded ? <ChevronDown size={14} aria-hidden /> : <ChevronUp size={14} aria-hidden />} Legenda
          </button>
          {location && <span className="location-key"><i style={{ background: "#2276d7" }} />Você</span>}
        </div>
      </div>
    </div>
  );
}
