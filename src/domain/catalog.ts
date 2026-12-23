export interface Station {
  id: string;
  name: string;
  state: string;
  elevation: number | null;
  lat: number;
  lon: number;
  /** Name der Messdatei oder `null`, wenn der DWD keine Jahreswerte anbietet. */
  file: string | null;
}

export interface Catalog {
  generatedAt: Date;
  stations: Station[];
}

const SUPPORTED_VERSION = 1;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isStation(value: unknown): value is Station {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.state === "string" &&
    (value.elevation === null || typeof value.elevation === "number") &&
    typeof value.lat === "number" &&
    typeof value.lon === "number" &&
    (value.file === null || typeof value.file === "string")
  );
}

/** Prüft den vom Updater erzeugten Katalog, bevor die Anwendung ihn verwendet. */
export function parseCatalog(input: unknown): Catalog {
  if (!isRecord(input) || input.version !== SUPPORTED_VERSION) {
    throw new TypeError("Der Datenkatalog hat ein unbekanntes Format.");
  }
  const generatedAt = new Date(String(input.generatedAt));
  const stations = input.stations;
  if (Number.isNaN(generatedAt.getTime()) || !Array.isArray(stations)) {
    throw new TypeError("Der Datenkatalog ist unvollständig.");
  }
  if (stations.length === 0 || !stations.every(isStation)) {
    throw new TypeError("Der Datenkatalog enthält ungültige Stationen.");
  }
  return { generatedAt, stations };
}

export function stationLabel(station: Station): string {
  return `${station.name} (${station.id})`;
}

/** Findet eine Station über Beschriftung, ID oder den Anfang ihres Namens. */
export function findStation(stations: readonly Station[], query: string): Station | null {
  const needle = query.trim().toLocaleLowerCase("de");
  if (!needle) return null;

  const id = /^\d{1,5}$/.test(needle) ? needle.padStart(5, "0") : null;
  const exact = stations.find(
    (station) => station.id === id || stationLabel(station).toLocaleLowerCase("de") === needle,
  );
  if (exact) return exact;

  const matches = stations.filter((station) =>
    station.name.toLocaleLowerCase("de").startsWith(needle),
  );
  return matches.find((station) => station.file !== null) ?? matches[0] ?? null;
}
