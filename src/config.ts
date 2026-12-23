/** Relativ zur Seite, damit die Anwendung auch in einem Unterverzeichnis läuft. */
export const CATALOG_URL = "data/catalog.json";
export const MEASUREMENTS_URL = "data/measurements/";
export const REQUEST_TIMEOUT_MS = 20_000;
/** Abstand der Versuche, solange der Updater die Daten erstmalig lädt. */
export const CATALOG_RETRY_MS = 10_000;

/** Entspricht dem Umbruch in style.css. */
export const NARROW_SCREEN = "(max-width: 720px)";

export const MAP_CENTER: [number, number] = [51.124, 8.965];
export const MAP_ZOOM = 5;
export const MAP_MAX_ZOOM = 19;
export const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
