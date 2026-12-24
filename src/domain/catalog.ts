export interface Station {
  id: string;
  name: string;
  state: string;
  elevation: number | null;
  lat: number;
  lon: number;
  /** Name der Messdatei oder `null`, wenn der DWD keine Jahreswerte anbietet. */
  file: string | null;
  /** Erstes und letztes Jahr der Messdatei. */
  period: [number, number] | null;
  /** Erwärmung in °C oder `null`, wenn die Messreihe keinen Vergleich erlaubt. */
  warming: number | null;
}

/** Jahr und Abweichung vom Mittel der Referenzperiode in °C. */
export type YearAnomaly = readonly [year: number, anomaly: number];

export interface Climate {
  baseline: [number, number];
  /** Zahl der Stationen, aus denen das Deutschlandmittel entsteht. */
  stations: number;
  /** Aufsteigend nach Jahren sortiert. */
  anomalies: YearAnomaly[];
}

export interface Catalog {
  generatedAt: Date;
  climate: Climate;
  stations: Station[];
}

const SUPPORTED_VERSION = 3;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isPair(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) && value.length === 2 && value.every((entry) => typeof entry === "number")
  );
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
    (value.file === null || typeof value.file === "string") &&
    (value.period === null || isPair(value.period)) &&
    (value.warming === null || typeof value.warming === "number")
  );
}

function isClimate(value: unknown): value is Climate {
  return (
    isRecord(value) &&
    isPair(value.baseline) &&
    typeof value.stations === "number" &&
    Array.isArray(value.anomalies) &&
    value.anomalies.every(isPair)
  );
}

/** Wahr nach einer Aktualisierung der Anwendung, bis der Updater die Daten erneuert hat. */
export function isOutdated(input: unknown): boolean {
  return isRecord(input) && typeof input.version === "number" && input.version < SUPPORTED_VERSION;
}

/** Prüft den vom Updater erzeugten Katalog, bevor die Anwendung ihn verwendet. */
export function parseCatalog(input: unknown): Catalog {
  if (!isRecord(input) || input.version !== SUPPORTED_VERSION) {
    throw new TypeError("Der Datenkatalog hat ein unbekanntes Format.");
  }
  const generatedAt = new Date(String(input.generatedAt));
  const { climate, stations } = input;
  if (Number.isNaN(generatedAt.getTime()) || !isClimate(climate) || !Array.isArray(stations)) {
    throw new TypeError("Der Datenkatalog ist unvollständig.");
  }
  if (stations.length === 0 || !stations.every(isStation)) {
    throw new TypeError("Der Datenkatalog enthält ungültige Stationen.");
  }
  return { generatedAt, climate, stations };
}

export function stationLabel(station: Station): string {
  return `${station.name} (${station.id})`;
}

/** Findet eine ausdrücklich gemeinte Station über Beschriftung oder ID. */
export function findStation(stations: readonly Station[], query: string): Station | null {
  const needle = query.trim().toLocaleLowerCase("de");
  // Fünfstellige Zahlen sind als Postleitzahl gemeint, kürzere als Stations-ID
  const id = /^\d{1,4}$/.test(needle) ? needle.padStart(5, "0") : null;
  return (
    stations.find(
      (station) => station.id === id || stationLabel(station).toLocaleLowerCase("de") === needle,
    ) ?? null
  );
}

/** Findet Stationen, die genauso heißen wie der gesuchte Ort; vergleichbare zuerst. */
export function findNamesake(stations: readonly Station[], place: string): Station | null {
  const needle = place.trim().toLocaleLowerCase("de");
  const matches = stations.filter((station) => station.name.toLocaleLowerCase("de") === needle);
  return (
    matches.find((station) => station.warming !== null) ??
    matches.find((station) => station.file !== null) ??
    matches[0] ??
    null
  );
}

/** Platz unter allen vergleichbaren Stationen, die stärkste Erwärmung zuerst. */
export function warmingRank(
  stations: readonly Station[],
  station: Station,
): { rank: number; total: number } | null {
  const own = station.warming;
  if (own === null) return null;
  const values = stations.flatMap(({ warming }) => (warming === null ? [] : [warming]));
  return { rank: values.filter((value) => value > own).length + 1, total: values.length };
}
