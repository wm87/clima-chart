import type { Station } from "../domain/catalog.ts";
import { temperatureExtremes, type YearRecord } from "../domain/series.ts";

const integer = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export const NOT_AVAILABLE = "k. A.";

export function formatCount(value: number): string {
  return integer.format(value);
}

export function formatValue(value: number | null, unit: string): string {
  return value === null ? NOT_AVAILABLE : `${decimal.format(value)} ${unit}`;
}

export function formatElevation(station: Station): string {
  return station.elevation === null
    ? NOT_AVAILABLE
    : `${integer.format(station.elevation)} m ü. NHN`;
}

/** Textalternative für das Diagramm. */
export function describeSeries(station: Station, records: readonly YearRecord[]): string {
  const period = `${records[0]?.year}–${records.at(-1)?.year}`;
  const extremes = temperatureExtremes(records);
  const temperature = extremes
    ? ` Jahresmitteltemperatur zwischen ${formatValue(extremes.min.temperature, "°C")} (${extremes.min.year})` +
      ` und ${formatValue(extremes.max.temperature, "°C")} (${extremes.max.year}).`
    : "";
  return `Jahresdiagramm für ${station.name}, ${period}.${temperature} Alle Werte stehen in der Tabelle darunter.`;
}
