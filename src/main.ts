import "@fontsource-variable/archivo/standard.css";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";
import "leaflet.fullscreen/dist/Control.FullScreen.css";
import "./style.css";

import { CATALOG_RETRY_MS, DEFAULT_STATION_ID } from "./config.ts";
import {
  findPlace,
  loadCatalog,
  loadHistory,
  loadSeries,
  NotFoundError,
  NotReadyError,
} from "./data/api.ts";
import { findNamesake, findStation, type Catalog, type Station } from "./domain/catalog.ts";
import { nearestComparable, type Position } from "./domain/geo.ts";
import { countMeasuring } from "./domain/history.ts";
import { Journey } from "./journey/journey.ts";
import { createMap } from "./map/createMap.ts";
import { StationLayer } from "./map/stationLayer.ts";
import type { GermanyScene } from "./scene/germanyScene.ts";
import { stationFromUrl, writeStationToUrl } from "./map/urlState.ts";
import { ChartPanel } from "./ui/chartPanel.ts";
import { requireElement } from "./ui/dom.ts";
import { describeDifference, formatCount, formatDistance } from "./ui/format.ts";
import { renderHero } from "./ui/hero.ts";
import { LifePanel } from "./ui/life.ts";
import { Search } from "./ui/search.ts";
import { setUpShareButton } from "./ui/share.ts";
import { StationCard } from "./ui/stationCard.ts";
import { StationFilter } from "./ui/stationFilter.ts";

const dateFormat = new Intl.DateTimeFormat("de-DE", { dateStyle: "long" });

const card = new StationCard();
const panel = new ChartPanel();
const status = requireElement("status", HTMLParagraphElement);
const workspace = requireElement("stationen", HTMLElement);
const stage = requireElement("scene", HTMLDivElement);
const layer = new StationLayer(createMap(requireElement("map", HTMLDivElement)), (station) => {
  void select(station).then(() => {
    card.reveal();
  });
});

/** So lange fährt die Kamera an den gesuchten Ort heran, bevor die Einzelheiten folgen. */
const APPROACH_MS = 1500;
/** Wie in style.css: Ab hier stehen Karte und Station untereinander. */
const STACKED_LAYOUT = "(max-width: 960px)";

let catalog: Catalog | null = null;
let scene: GermanyScene | null = null;
let journey: Journey | null = null;
let pendingSelection: AbortController | null = null;

function errorMessage(error: unknown): string {
  if (error instanceof DOMException && error.name === "TimeoutError") {
    return "Der Server antwortet nicht.";
  }
  if (error instanceof TypeError && !navigator.onLine)
    return "Es besteht keine Internetverbindung.";
  return error instanceof Error ? error.message : String(error);
}

function showProblem(title: string, message: string): void {
  card.showMessage(message);
  panel.showMessage(title, message);
  status.textContent = `${title}. ${message}`;
}

async function select(station: Station, context?: string): Promise<void> {
  if (!catalog) return;
  const { baseline } = catalog.climate;
  pendingSelection?.abort();
  const selection = new AbortController();
  pendingSelection = selection;

  layer.highlight(station);
  card.showStation(station, catalog.stations, context);
  writeStationToUrl(station.id);

  if (station.file === null) {
    showProblem(station.name, "Für diese Station bietet der DWD keine Jahreswerte an.");
    return;
  }
  try {
    const records = await loadSeries(station.file, selection.signal);
    if (selection.signal.aborted) return;
    if (records.length === 0) {
      showProblem(station.name, "Die Messdatei dieser Station enthält keine Jahreswerte.");
      return;
    }
    card.showSeries(station, records, baseline);
    panel.showSeries(station, records, baseline);
    status.textContent = `${station.name}: ${formatCount(records.length)} Jahre geladen.`;
  } catch (error) {
    if (selection.signal.aborted) return;
    showProblem(
      station.name,
      error instanceof NotFoundError
        ? "Die Daten wurden inzwischen aktualisiert. Bitte laden Sie die Seite neu."
        : errorMessage(error),
    );
  }
}

/** Fährt im Modell an die Station heran, wenn es dafür sichtbar genug ist. */
async function approach(station: Station): Promise<void> {
  if (!scene || station.warming === null) return;
  const animated = scene.isInView && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  requireElement("scene-pin", HTMLParagraphElement).textContent =
    `${station.name}: ${describeDifference(station.warming)}`;
  journey?.showToday();
  scene.focus(station, animated);
  if (animated) await new Promise((resolve) => setTimeout(resolve, APPROACH_MS));
}

/** Zeigt ein Suchergebnis: Modell und Karte dorthin bewegen, Station laden und ins Bild holen. */
async function present(station: Station, message: string, context?: string): Promise<void> {
  layer.reveal(station);
  search.setMessage(message);
  await Promise.all([select(station, context), approach(station)]);
  // Auf schmalen Bildschirmen steht die Station unter der Karte, gesucht ist aber das Ergebnis
  if (matchMedia(STACKED_LAYOUT).matches) card.reveal("start");
  else workspace.scrollIntoView();
}

async function showNearest(position: Position, origin: string): Promise<void> {
  const nearest = nearestComparable(catalog?.stations ?? [], position);
  if (!nearest) {
    search.setMessage("In den Daten gibt es keine vergleichbare Station.");
    return;
  }
  const { station, kilometers } = nearest;
  await present(
    station,
    `Nächste Station mit langer Messreihe zu ${origin}: ${station.name}, ${formatDistance(kilometers)} entfernt.`,
    `Nächste Station zu ${origin}, ${formatDistance(kilometers)} entfernt`,
  );
}

const search = new Search({
  onQuery: async (query) => {
    const stations = catalog?.stations ?? [];
    const namesake = findNamesake(stations, query);
    // Ohne Vergleichsdaten hilft eine Station in der Nähe mehr als die gleichnamige
    const station =
      findStation(stations, query) ?? (namesake && namesake.warming !== null ? namesake : null);
    if (station) {
      await present(station, `Station ${station.name} wird angezeigt.`);
      return;
    }
    try {
      const place = await findPlace(query, new AbortController().signal);
      if (place) await showNearest(place, place.name);
      else if (namesake) await present(namesake, `Station ${namesake.name} wird angezeigt.`);
      else search.setMessage(`„${query.trim()}“ wurde in Deutschland nicht gefunden.`);
    } catch (error) {
      search.setMessage(`Die Ortssuche ist nicht erreichbar. ${errorMessage(error)}`);
    }
  },
  onPosition: (position) => void showNearest(position, "Ihrem Standort"),
});
const filter = new StationFilter((includeMissing) => {
  layer.includeMissing(includeMissing);
});
setUpShareButton((message) => {
  status.textContent = message;
});

/** Lädt das Modell nach; ohne WebGL oder Stationsdaten läuft die Zeitreise auch ohne. */
async function showScene(journey: Journey, stations: readonly Station[]): Promise<void> {
  const [histories, { GermanyScene }] = await Promise.all([
    loadHistory(stations),
    import("./scene/germanyScene.ts"),
  ]);
  journey.addStations((year) => countMeasuring(histories, year));
  scene = GermanyScene.create({
    canvas: requireElement("scene-canvas", HTMLCanvasElement),
    surroundings: requireElement("hero", HTMLElement),
    pin: requireElement("scene-pin", HTMLParagraphElement),
    tooltip: requireElement("scene-tooltip", HTMLParagraphElement),
    histories,
    describe: ({ name }, year, anomaly) => {
      const difference = describeDifference(anomaly);
      return year === null ? `${name}: ${difference}` : `${name} ${year}: ${difference}`;
    },
    onSelect: (station) => void present(station, `Station ${station.name} wird angezeigt.`),
  });
  stage.hidden = !scene;
  if (scene) {
    journey.attach(scene);
    scene.grow();
  }
  journey.autoplay();
}

/** Gibt dem Browser Zeit zum Zeichnen und Reagieren, bevor der nächste Schritt beginnt. */
function nextTask(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve));
}

/** Wartet beim allerersten Start, bis der Updater den Katalog bereitstellt. */
async function waitForCatalog(): Promise<Catalog> {
  for (;;) {
    try {
      return await loadCatalog();
    } catch (error) {
      if (!(error instanceof NotReadyError)) throw error;
      showProblem(
        "Daten werden vorbereitet",
        "Die Messdaten werden gerade vom DWD geladen. Die Seite aktualisiert sich von selbst.",
      );
      await new Promise((resolve) => setTimeout(resolve, CATALOG_RETRY_MS));
    }
  }
}

try {
  catalog = await waitForCatalog();
  const { climate, generatedAt, stations } = catalog;
  const warming = renderHero(climate);
  await nextTask();
  if (warming) {
    journey = new Journey(climate, warming);
    showScene(journey, stations).catch((error: unknown) => {
      console.warn("Das Modell ist nicht verfügbar:", error);
      stage.hidden = true;
    });
    new LifePanel(climate);
  }
  filter.setCounts(layer.setStations(stations));
  filter.setScale(stations);
  await nextTask();
  search.setStations(stations);
  requireElement("data-date", HTMLElement).textContent = dateFormat.format(generatedAt);

  const shared = stationFromUrl(location.search);
  const initial =
    stations.find(({ id }) => id === shared) ??
    stations.find(({ id }) => id === DEFAULT_STATION_ID) ??
    stations.find(({ file }) => file !== null);
  if (initial) {
    if (initial.id === shared && !location.hash) layer.reveal(initial);
    await select(initial);
  }
} catch (error) {
  console.error("KlimaChart konnte nicht gestartet werden:", error);
  showProblem("Messdaten nicht geladen", errorMessage(error));
}
