import type { Map as MapLibreMap, RasterTileSource } from "maplibre-gl";

const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
const SOURCE = "traffic-flow";
const LAYER = "traffic-flow-raster";
export const TRAFFIC_MIN_ZOOM = 10;
const TRAFFIC_MAX_ZOOM = 16;
const REFRESH_MS = 3 * 60_000;
export const TRAFFIC_BOUNDS: [number, number, number, number] = [-38.75, -13.12, -38.23, -12.72];

const tileUrl = () => new URL(
  `${apiBase}/api/v1/traffic/tiles/{z}/{x}/{y}?frame=${Math.floor(Date.now() / REFRESH_MS)}`,
  window.location.origin,
).href.replaceAll("%7B", "{").replaceAll("%7D", "}");

export type TrafficStatus = "loading" | "active" | "error" | "outside";

export function attachTrafficLayer(map: MapLibreMap, onStatus: (status: TrafficStatus) => void) {
  let failed = false;
  let tileSeen = false;
  const inView = () => {
    const bounds = map.getBounds();
    return map.getZoom() >= TRAFFIC_MIN_ZOOM &&
      bounds.getWest() <= TRAFFIC_BOUNDS[2] && bounds.getEast() >= TRAFFIC_BOUNDS[0] &&
      bounds.getSouth() <= TRAFFIC_BOUNDS[3] && bounds.getNorth() >= TRAFFIC_BOUNDS[1];
  };

  const update = () => {
    onStatus(!inView() ? "outside" : failed ? "error" : tileSeen && map.isSourceLoaded(SOURCE) ? "active" : "loading");
  };
  const onData = (event: { sourceId: string; sourceDataType?: string }) => {
    if (event.sourceId !== SOURCE) return;
    if (event.sourceDataType === "content") tileSeen = true;
    update();
  };
  const onError = (event: { error: Error; sourceId?: string }) => {
    if (event.sourceId === SOURCE || event.error.message.includes("/api/v1/traffic/tiles/")) {
      failed = true;
      update();
    }
  };

  map.on("sourcedata", onData);
  map.on("error", onError);
  map.on("moveend", update);
  map.addSource(SOURCE, {
    type: "raster", tiles: [tileUrl()], tileSize: 256,
    minzoom: TRAFFIC_MIN_ZOOM, maxzoom: TRAFFIC_MAX_ZOOM, bounds: TRAFFIC_BOUNDS,
    attribution: '<a href="https://www.tomtom.com/legal/en_gb/product-attributions/" target="_blank" rel="noopener noreferrer">© TomTom</a>',
  });
  map.addLayer({
    id: LAYER, type: "raster", source: SOURCE, minzoom: TRAFFIC_MIN_ZOOM,
    paint: { "raster-opacity": 0.85, "raster-fade-duration": 0 },
  }, "station-dot");
  update();

  const refresh = () => {
    if (document.visibilityState !== "visible" || !inView()) return;
    const source = map.getSource(SOURCE) as RasterTileSource | undefined;
    if (!source) return;
    failed = false;
    tileSeen = false;
    source.setTiles([tileUrl()]);
    update();
  };
  const timer = window.setInterval(refresh, REFRESH_MS);
  document.addEventListener("visibilitychange", refresh);

  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", refresh);
    map.off("sourcedata", onData);
    map.off("error", onError);
    map.off("moveend", update);
    if (map.getLayer(LAYER)) map.removeLayer(LAYER);
    if (map.getSource(SOURCE)) map.removeSource(SOURCE);
  };
}
