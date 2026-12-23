import L from "leaflet";
import { geocoder } from "leaflet-control-geocoder";
import { FullScreen } from "leaflet.fullscreen";
import { MAP_CENTER, MAP_MAX_ZOOM, MAP_ZOOM, TILE_URL } from "../config.ts";
import { CoordinatesControl, HomeControl, LegendControl } from "./controls.ts";
import { FULLSCREEN_ICONS, ZOOM_IN_ICON, ZOOM_OUT_ICON } from "./icons.ts";
import { syncMapWithUrl } from "./urlState.ts";

export function createMap(container: HTMLElement): L.Map {
  const map = L.map(container, { zoomControl: false, maxZoom: MAP_MAX_ZOOM });
  map.setView(MAP_CENTER, MAP_ZOOM);

  L.tileLayer(TILE_URL, {
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende',
    maxZoom: MAP_MAX_ZOOM,
  }).addTo(map);
  map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');

  new HomeControl({ position: "topleft" }).addTo(map);
  L.control
    .zoom({
      zoomInTitle: "Vergrößern",
      zoomInText: ZOOM_IN_ICON,
      zoomOutTitle: "Verkleinern",
      zoomOutText: ZOOM_OUT_ICON,
    })
    .addTo(map);
  new FullScreen({
    position: "topleft",
    title: "Vollbild anzeigen",
    titleCancel: "Vollbild schließen",
    content: FULLSCREEN_ICONS,
    forceSeparateButton: true,
  }).addTo(map);
  geocoder({
    collapsed: false,
    position: "topright",
    placeholder: "Ort oder Adresse suchen",
    inputLabel: "Ort oder Adresse",
    errorMessage: "Keine passenden Orte gefunden.",
    iconLabel: "Ortssuche starten",
  }).addTo(map);
  L.control.scale({ position: "bottomleft", imperial: false }).addTo(map);
  new CoordinatesControl({ position: "bottomleft" }).addTo(map);

  new LegendControl({ position: "bottomright" }).addTo(map);

  syncMapWithUrl(map);
  return map;
}
