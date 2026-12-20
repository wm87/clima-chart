import L from "leaflet";

const MAX_MAP_ZOOM = 19;
const DEFAULT_CENTER = [51.124, 8.965];
const DEFAULT_ZOOM = 5;

const map = L.map("map", {
  zoomControl: false,
  attributionControl: true,
  maxZoom: MAX_MAP_ZOOM
}).setView(DEFAULT_CENTER, DEFAULT_ZOOM);

L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  maxZoom: MAX_MAP_ZOOM
}).addTo(map);

function safeAddControl(factory, label) {
  try {
    const control = factory();
    if (control && typeof control.addTo === "function") control.addTo(map);
  } catch (error) {
    console.warn(`Karten-Steuerelement "${label}" konnte nicht geladen werden:`, error);
  }
}

safeAddControl(() => {
  const HomeControl = L.Control.extend({
    options: { position: "topleft" },
    onAdd() {
      const button = L.DomUtil.create("button", "leaflet-bar leaflet-control-home");
      button.type = "button";
      button.title = "Standardansicht (Deutschland)";
      button.setAttribute("aria-label", "Standardansicht (Deutschland)");
      button.innerHTML =
        '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m3 10 9-7 9 7M5.5 9v11h13V9M9 20v-7h6v7" /></svg>';

      L.DomEvent.disableClickPropagation(button);
      L.DomEvent.on(button, "click", (event) => {
        L.DomEvent.preventDefault(event);
        map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
      });
      return button;
    }
  });
  return new HomeControl();
}, "HomeControl");

if (L.Control && typeof L.Control.geocoder === "function") {
  safeAddControl(
    () =>
      L.Control.geocoder({
        defaultMarkGeocode: true,
        collapsed: false,
        position: "topright",
        placeholder: "Ort oder Adresse suchen",
        inputLabel: "Ort oder Adresse",
        errorMessage: "Keine passenden Orte gefunden.",
        iconLabel: "Ortsuche öffnen"
      }),
    "geocoder"
  );
}

if (L.control && typeof L.control.mousePosition === "function") {
  safeAddControl(
    () =>
      L.control.mousePosition({
        position: "bottomleft",
        numDigits: 5,
        prefix: "Koordinaten:"
      }),
    "mousePosition"
  );
}

if (L.control && typeof L.control.fullscreen === "function") {
  safeAddControl(
    () =>
      L.control.fullscreen({
        position: "topleft",
        title: {
          false: "Vollbild anzeigen",
          true: "Vollbild schließen"
        }
      }),
    "fullscreen"
  );
}

if (L.control && typeof L.control.graphicScale === "function") {
  safeAddControl(
    () =>
      L.control.graphicScale({
        fill: "hollow",
        position: "bottomleft"
      }),
    "graphicScale"
  );
}

if (typeof L.Hash === "function") {
  try {
    new L.Hash(map);
  } catch (error) {
    console.warn("Karten-URL-Synchronisation konnte nicht initialisiert werden:", error);
  }
}

if (map.attributionControl && typeof map.attributionControl.setPrefix === "function") {
  map.attributionControl.setPrefix(
    '<a href="https://leafletjs.com" title="A JS library for interactive maps">Leaflet</a>'
  );
}

export { map };
export default map;
