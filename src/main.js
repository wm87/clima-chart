import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";
import "leaflet-control-geocoder/dist/Control.Geocoder.css";
import "leaflet-graphicscale/dist/Leaflet.GraphicScale.min.css";
import "leaflet-mouse-position/src/L.Control.MousePosition.css";
import "leaflet.fullscreen/dist/Control.FullScreen.css";
import "./style.css";

window.L = L;

await import("leaflet-control-geocoder");
await import("leaflet-graphicscale");
await import("leaflet-mouse-position");
await import("leaflet.fullscreen");
await import("leaflet-hash");

function loadClassicScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Skript konnte nicht geladen werden: ${src}`));
    document.head.append(script);
  });
}

async function startApplication() {
  await loadClassicScript("/js/ConvKlimaStat.js");
  await loadClassicScript("/js/array4DataNames.js");

  const [{ default: map }, { initStationLayer }, { showNoData }] = await Promise.all([
    import("./js/mapInit.js"),
    import("./js/stationHandlers.js"),
    import("./js/chartHandler.js")
  ]);

  showNoData();
  await initStationLayer(map);
  const statusEl = document.getElementById("status");
  if (statusEl) statusEl.textContent = "Stationsdaten geladen. Wählen Sie eine Station auf der Karte.";
}

startApplication().catch((error) => {
  console.error("KlimaChart konnte nicht gestartet werden:", error);
  const statusEl = document.getElementById("status");
  if (statusEl) {
    statusEl.textContent = `Die Anwendung konnte nicht vollständig gestartet werden: ${error.message}`;
  }
});
