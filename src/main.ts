import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";
import "leaflet-control-geocoder/dist/Control.Geocoder.css";
import "leaflet.fullscreen/dist/Control.FullScreen.css";
import "./style.css";

import { CATALOG_RETRY_MS } from "./config.ts";
import { loadCatalog, loadSeries, NotFoundError } from "./data/api.ts";
import { stationLabel, type Catalog, type Station } from "./domain/catalog.ts";
import { createMap } from "./map/createMap.ts";
import { StationLayer } from "./map/stationLayer.ts";
import { requireElement } from "./ui/dom.ts";
import { StationFilter } from "./ui/stationFilter.ts";
import { StationPanel } from "./ui/stationPanel.ts";
import { StationSearch } from "./ui/stationSearch.ts";

const dateFormat = new Intl.DateTimeFormat("de-DE", { dateStyle: "long" });

const panel = new StationPanel();
const map = createMap(requireElement("map", HTMLDivElement));
const layer = new StationLayer(map, (station) => void select(station));
const filter = new StationFilter((onlyWithData) => {
  filter.setCounts(layer.showOnlyWithData(onlyWithData));
});
const search = new StationSearch((station) => {
  layer.reveal(station);
  void select(station);
});

let pendingSelection: AbortController | null = null;

function errorMessage(error: unknown): string {
  if (error instanceof DOMException && error.name === "TimeoutError") {
    return "Der Server antwortet nicht.";
  }
  return error instanceof Error ? error.message : String(error);
}

async function select(station: Station): Promise<void> {
  pendingSelection?.abort();
  const selection = new AbortController();
  pendingSelection = selection;

  const label = stationLabel(station);
  layer.highlight(station);
  panel.showStation(station);

  if (station.file === null) {
    panel.showEmpty(
      "Keine Messdaten verfügbar",
      `Für ${label} bietet der DWD keine Jahreswerte an.`,
    );
    panel.setStatus(`${label}: keine Messdaten verfügbar.`);
    return;
  }

  panel.setStatus(`Messdaten für ${label} werden geladen …`);
  try {
    const records = await loadSeries(station.file, selection.signal);
    if (selection.signal.aborted) return;
    if (records.length === 0) {
      panel.showEmpty("Keine Jahreswerte", `Die Messdatei von ${label} enthält keine Jahreswerte.`);
      panel.setStatus(`${label}: keine auswertbaren Jahreswerte.`);
      return;
    }
    panel.showSeries(station, records);
    panel.setStatus(`${label}: ${records.length} Jahreswerte geladen.`);
  } catch (error) {
    if (selection.signal.aborted) return;
    const reason =
      error instanceof NotFoundError
        ? "Die Daten wurden inzwischen aktualisiert. Bitte laden Sie die Seite neu."
        : errorMessage(error);
    panel.showEmpty("Messdaten nicht geladen", reason);
    panel.setStatus(`Die Messdaten für ${label} konnten nicht geladen werden.`);
  }
}

/** Wartet beim allerersten Start, bis der Updater den Katalog bereitstellt. */
async function waitForCatalog(): Promise<Catalog> {
  for (;;) {
    try {
      return await loadCatalog();
    } catch (error) {
      if (!(error instanceof NotFoundError)) throw error;
      panel.showEmpty(
        "Daten werden vorbereitet",
        "Die Stationsdaten werden erstmalig vom DWD geladen. Die Seite aktualisiert sich von selbst.",
      );
      panel.setStatus("Stationsdaten werden erstmalig geladen …");
      await new Promise((resolve) => setTimeout(resolve, CATALOG_RETRY_MS));
    }
  }
}

try {
  const catalog = await waitForCatalog();
  filter.setCounts(layer.setStations(catalog.stations));
  search.setStations(catalog.stations);
  requireElement("data-date", HTMLElement).textContent = dateFormat.format(catalog.generatedAt);
  panel.showEmpty(
    "Noch keine Station ausgewählt",
    "Wählen Sie einen Marker auf der Karte oder suchen Sie eine Station.",
  );
  panel.setStatus("Stationsdaten geladen.");
} catch (error) {
  console.error("KlimaChart konnte nicht gestartet werden:", error);
  panel.showEmpty("Stationsdaten nicht geladen", errorMessage(error));
  panel.setStatus("Die Stationsdaten konnten nicht geladen werden.");
}
