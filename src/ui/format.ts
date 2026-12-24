import type { Station } from "../domain/catalog.ts";
import { extremes, type Period, type Warming } from "../domain/insights.ts";
import type { YearRecord } from "../domain/series.ts";

const integer = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export const NOT_AVAILABLE = "k. A.";

export function formatCount(value: number): string {
  return integer.format(value);
}

/** Zahl mit echtem Minuszeichen und geschütztem Leerzeichen vor der Einheit. */
function withUnit(text: string, unit: string): string {
  return `${text.replace("-", "−")}\u00a0${unit}`;
}

export function formatTemperature(value: number | null): string {
  return value === null ? NOT_AVAILABLE : withUnit(decimal.format(value), "°C");
}

export function formatPrecipitation(value: number | null): string {
  return value === null ? NOT_AVAILABLE : withUnit(integer.format(value), "mm");
}

export function formatElevation(station: Station): string {
  return station.elevation === null
    ? NOT_AVAILABLE
    : `${integer.format(station.elevation)}\u00a0m ü. NHN`;
}

/** Zeitraum mit Wortverbindern, damit er nicht am Strich umbricht. */
export function formatPeriod([first, last]: Period): string {
  return `${first}\u2060–\u2060${last}`;
}

export function formatDistance(kilometers: number): string {
  return kilometers < 1 ? "weniger als 1\u00a0km" : `${integer.format(kilometers)}\u00a0km`;
}

/** Abweichung in Worten, zum Beispiel „1,9 °C wärmer“. */
export function describeDifference(difference: number): string {
  const rounded = Math.round(difference * 10) / 10;
  if (rounded === 0) return "genauso warm";
  return `${formatTemperature(Math.abs(rounded))} ${rounded > 0 ? "wärmer" : "kälter"}`;
}

/** Vergleichswort zur Abweichung: „genauso warm wie“, aber „wärmer als“. */
export function comparisonWord(difference: number): "wie" | "als" {
  return describeDifference(difference) === "genauso warm" ? "wie" : "als";
}

/** Setzt eine Abweichung fort: „2,2 °C wärmer“ + „war es hier 2016–2025 im Mittel als 1961–1990.“ */
export function continueComparison(
  { recent, difference }: Warming,
  baseline: Period,
  place: string,
): string {
  const relation = comparisonWord(difference);
  return `war es ${place} ${formatPeriod(recent)} im Mittel ${relation} ${formatPeriod(baseline)}.`;
}

/** Textalternative für die Diagramme. */
export function describeSeries(station: Station, records: readonly YearRecord[]): string {
  const period = formatPeriod([records[0]?.year ?? 0, records.at(-1)?.year ?? 0]);
  const temperature = extremes(records, "temperature");
  const range = temperature
    ? ` Jahresmittel zwischen ${formatTemperature(temperature.min.value)} (${temperature.min.year})` +
      ` und ${formatTemperature(temperature.max.value)} (${temperature.max.year}).`
    : "";
  return `Temperaturverlauf für ${station.name}, ${period}.${range} Alle Werte stehen in der Tabelle darunter.`;
}
