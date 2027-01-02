import type { GeoJSONSource, Map as MapLibreMap, ExpressionSpecification } from "maplibre-gl";
import type { FeatureCollection, Point } from "geojson";
import type { HeatmapMode } from "./heatmap";

const SOURCE = "bike-availability-heatmap";
const LAYER = "availability-heat";
const PALETTES: Record<HeatmapMode, ExpressionSpecification> = {
  bikes: ["interpolate", ["linear"], ["heatmap-density"], 0, "rgba(49,160,134,0)", 0.12, "#b8e6a2", 0.4, "#54c07b", 0.7, "#007b68", 1, "#004e46"],
  docks: ["interpolate", ["linear"], ["heatmap-density"], 0, "rgba(68,174,228,0)", 0.12, "#c4edff", 0.4, "#51b7e1", 0.7, "#2368c4", 1, "#243d88"],
};

export function addHeatmapLayer(map: MapLibreMap) {
  map.addSource(SOURCE, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  map.addLayer({
    id: LAYER, type: "heatmap", source: SOURCE, layout: { visibility: "none" },
    paint: {
      "heatmap-weight": ["get", "weight"],
      "heatmap-color": PALETTES.bikes,
      "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 8, 12, 11, 26, 13, 42, 16, 55],
      "heatmap-intensity": 1.25,
      "heatmap-opacity": 0.82,
    },
  });
}

export function updateHeatmapLayer(map: MapLibreMap, enabled: boolean, mode: HeatmapMode, data: FeatureCollection<Point>) {
  (map.getSource(SOURCE) as GeoJSONSource).setData(data);
  map.setPaintProperty(LAYER, "heatmap-color", PALETTES[mode]);
  map.setLayoutProperty(LAYER, "visibility", enabled ? "visible" : "none");
}
