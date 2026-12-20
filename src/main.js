import L from "leaflet";
import Chart from "chart.js/auto";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.css";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";
import "leaflet-control-geocoder/dist/Control.Geocoder.css";
import "leaflet-graphicscale/dist/Leaflet.GraphicScale.min.css";
import "leaflet-mouse-position/src/L.Control.MousePosition.css";
import "leaflet.fullscreen/dist/Control.FullScreen.css";
import "font-awesome/css/font-awesome.min.css";
import "./style.css";

window.L = L;
window.Chart = Chart;

await import("leaflet.markercluster");
await import("leaflet-control-geocoder");
await import("leaflet-graphicscale");
await import("leaflet-mouse-position");
await import("leaflet.fullscreen");
await import("leaflet-hash");

function loadClassicScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error(`Skript konnte nicht geladen werden: ${src}`));
    document.head.append(script);
  });
}

await loadClassicScript("/js/ConvKlimaStat.js");
await loadClassicScript("/js/array4DataNames.js");
await import("./js/mapInit.js");
await import("./js/chartHandler.js");
await import("./js/stationHandlers.js");
window.StationHandlers.initStationLayer(window.map);
