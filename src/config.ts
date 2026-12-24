/** Relativ zur Seite, damit die Anwendung auch in einem Unterverzeichnis läuft. */
export const CATALOG_URL = "data/catalog.json";
export const HISTORY_URL = "data/history.json";
export const MEASUREMENTS_URL = "data/measurements/";
export const PLACE_SEARCH_URL = "https://nominatim.openstreetmap.org/search";
export const REQUEST_TIMEOUT_MS = 20_000;
/** Abstand der Versuche, solange der Updater die Daten erstmalig lädt. */
export const CATALOG_RETRY_MS = 10_000;

/** Startansicht: Hohenpeißenberg misst seit 1781 und zeigt die Erwärmung besonders gut. */
export const DEFAULT_STATION_ID = "02290";

/** Ausschnitt, der Deutschland zeigt; die Zoomstufe folgt aus der Größe der Karte. */
export const GERMANY: [[number, number], [number, number]] = [
  [47.4, 6.4],
  [54.95, 14.4],
];
export const MAP_MAX_ZOOM = 19;
export const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
