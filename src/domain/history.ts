import type { Station } from "./catalog.ts";

/** Jährliche Abweichungen einer Station vom Mittel der Referenzperiode in °C. */
export interface StationHistory {
  station: Station;
  /** Erstes Jahr der Reihe; `anomalies` enthält ab hier einen Eintrag je Jahr. */
  first: number;
  anomalies: readonly (number | null)[];
}

const SUPPORTED_VERSION = 3;
const TENTH = 10;

function isRow(value: unknown): value is [number, (number | null)[]] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === "number" &&
    Array.isArray(value[1]) &&
    value[1].every((entry) => entry === null || typeof entry === "number")
  );
}

/** Prüft die Zeitreise des Updaters und ordnet sie den Stationen des Katalogs zu. */
export function parseHistory(input: unknown, stations: readonly Station[]): StationHistory[] {
  const content = input as { version?: unknown; stations?: unknown } | null;
  if (content?.version !== SUPPORTED_VERSION || typeof content.stations !== "object") {
    throw new TypeError("Die Zeitreise hat ein unbekanntes Format.");
  }
  const rows = new Map<string, unknown>(Object.entries(content.stations ?? {}));
  return stations.flatMap((station) => {
    const row = rows.get(station.id);
    if (row === undefined) return [];
    if (!isRow(row)) throw new TypeError(`Die Zeitreise von ${station.name} ist ungültig.`);
    const [first, tenths] = row;
    return [
      { station, first, anomalies: tenths.map((value) => (value === null ? null : value / TENTH)) },
    ];
  });
}

export function anomalyIn({ first, anomalies }: StationHistory, year: number): number | null {
  return anomalies[year - first] ?? null;
}

/** Zahl der Stationen mit einem Messwert in diesem Jahr. */
export function countMeasuring(histories: readonly StationHistory[], year: number): number {
  return histories.filter((history) => anomalyIn(history, year) !== null).length;
}
