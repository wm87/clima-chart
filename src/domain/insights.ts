import type { YearRecord } from "./series.ts";

export type Period = readonly [first: number, last: number];
export type Measure = "temperature" | "precipitation";

export interface YearValue {
  year: number;
  value: number;
}

export interface StripeValue {
  year: number;
  /** Abweichung in °C oder `null`, wenn für das Jahr kein Wert vorliegt. */
  anomaly: number | null;
}

export interface Warming {
  recent: Period;
  /** Mittel des jüngsten Jahrzehnts minus Mittel der Referenzperiode in °C. */
  difference: number;
}

const DECADE = 10;
const MIN_DECADE_VALUES = 8;
/** Anteil der Jahre, die ein Zeitraum mindestens enthalten muss. */
const MIN_COVERAGE = 0.8;

function average(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function measured(records: readonly YearRecord[], measure: Measure): YearValue[] {
  return records.flatMap((record) => {
    const value = record[measure];
    return value === null ? [] : [{ year: record.year, value }];
  });
}

/** Mittel eines Zeitraums oder `null`, wenn zu viele Jahre fehlen. */
export function periodMean(records: readonly YearRecord[], [first, last]: Period): number | null {
  const values = measured(records, "temperature")
    .filter(({ year }) => year >= first && year <= last)
    .map(({ value }) => value);
  return values.length >= (last - first + 1) * MIN_COVERAGE ? average(values) : null;
}

export function stationWarming(records: readonly YearRecord[], baseline: Period): Warming | null {
  const last = measured(records, "temperature").at(-1)?.year;
  if (last === undefined) return null;
  const recent: Period = [last - DECADE + 1, last];
  const before = periodMean(records, baseline);
  const now = periodMean(records, recent);
  // Ein Jahrzehnt innerhalb der Referenzperiode wäre kein Vergleich
  if (before === null || now === null || recent[0] <= baseline[1]) return null;
  return { recent, difference: now - before };
}

export function nationalWarming(anomalies: readonly (readonly [number, number])[]): Warming | null {
  const decade = anomalies.slice(-DECADE);
  const first = decade[0];
  const last = decade.at(-1);
  if (!first || !last || last[0] - first[0] !== DECADE - 1) return null;
  return { recent: [first[0], last[0]], difference: average(decade.map(([, value]) => value)) };
}

/** Jahre mit dem niedrigsten und höchsten Wert; bei Gleichstand gilt das jüngste. */
export function extremes(
  records: readonly YearRecord[],
  measure: Measure,
): { min: YearValue; max: YearValue } | null {
  const [first, ...rest] = measured(records, measure);
  if (!first) return null;
  return rest.reduce(
    ({ min, max }, entry) => ({
      min: entry.value <= min.value ? entry : min,
      max: entry.value >= max.value ? entry : max,
    }),
    { min: first, max: first },
  );
}

/** Mittel der jeweils letzten zehn Jahre; `null`, solange zu wenige Werte vorliegen. */
export function decadeMeans(records: readonly YearRecord[]): (number | null)[] {
  return records.map((_, index) => {
    const window = records
      .slice(Math.max(0, index - DECADE + 1), index + 1)
      .flatMap(({ temperature }) => (temperature === null ? [] : [temperature]));
    return window.length >= MIN_DECADE_VALUES ? average(window) : null;
  });
}

/** Abweichungen je Jahr, ersatzweise vom Mittel der gesamten Messreihe. */
export function stripeValues(
  records: readonly YearRecord[],
  baseline: Period,
): { usesBaseline: boolean; stripes: StripeValue[] } {
  const reference = periodMean(records, baseline);
  const values = measured(records, "temperature").map(({ value }) => value);
  const zero = reference ?? (values.length > 0 ? average(values) : 0);
  return {
    usesBaseline: reference !== null,
    stripes: records.map(({ year, temperature }) => ({
      year,
      anomaly: temperature === null ? null : temperature - zero,
    })),
  };
}
