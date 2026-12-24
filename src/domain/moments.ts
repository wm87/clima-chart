import type { YearAnomaly } from "./catalog.ts";
import type { Period } from "./insights.ts";

export type MomentKind = "start" | "coldest" | "collapse" | "lastCooler" | "warmest";

/** Ein Jahr, an dem die Zeitreise kurz verweilt. */
export interface Moment {
  year: number;
  kind: MomentKind;
}

/** Ein Einbruch zählt erst, wenn mehr als die Hälfte der Stationen ausfällt. */
const COLLAPSE_SHARE = 0.5;

function extreme(anomalies: readonly YearAnomaly[], direction: 1 | -1): number | undefined {
  return anomalies.reduce<YearAnomaly | undefined>(
    (best, entry) => (!best || entry[1] * direction > best[1] * direction ? entry : best),
    undefined,
  )?.[0];
}

/** Letztes Jahr, das kühler war als das Mittel der Referenzperiode. */
export function lastCoolerYear(anomalies: readonly YearAnomaly[]): number | null {
  return anomalies.findLast(([, anomaly]) => anomaly < 0)?.[0] ?? null;
}

/** Findet die Wendepunkte in den Daten, damit sie nach jedem Update noch stimmen. */
export function findMoments(
  anomalies: readonly YearAnomaly[],
  measuring: (year: number) => number,
): Moment[] {
  const collapse = anomalies.find(
    ([year], index) => index > 0 && measuring(year) < measuring(year - 1) * COLLAPSE_SHARE,
  );
  const candidates: [MomentKind, number | null | undefined][] = [
    ["start", anomalies[0]?.[0]],
    ["coldest", extreme(anomalies, -1)],
    ["collapse", collapse?.[0]],
    ["lastCooler", lastCoolerYear(anomalies)],
    ["warmest", extreme(anomalies, 1)],
  ];
  const moments = new Map<number, Moment>();
  for (const [kind, year] of candidates) {
    if (typeof year === "number" && !moments.has(year)) moments.set(year, { year, kind });
  }
  return [...moments.values()].sort((a, b) => a.year - b.year);
}

export interface Life {
  /** Lebensjahre mit Messwert, das Geburtsjahr eingeschlossen. */
  years: number;
  warmer: number;
  /** Wie viele der zehn wärmsten Jahre in dieses Leben fallen. */
  hottest: number;
  /** Vergleich mit den ersten zehn Lebensjahren, sobald sie vor dem jüngsten Jahrzehnt liegen. */
  childhood: { period: Period; recent: Period; difference: number } | null;
}

const DECADE = 10;

function mean(anomalies: readonly YearAnomaly[]): number {
  return anomalies.reduce((sum, [, anomaly]) => sum + anomaly, 0) / anomalies.length;
}

/** Stellt ein Leben in die Temperaturreihe. */
export function describeLife(anomalies: readonly YearAnomaly[], birthYear: number): Life {
  const lived = anomalies.filter(([year]) => year >= birthYear);
  const hottest = anomalies.toSorted((a, b) => b[1] - a[1]).slice(0, DECADE);
  const childhood = lived.slice(0, DECADE);
  const recent = anomalies.slice(-DECADE);
  const childhoodEnd = childhood.at(-1)?.[0] ?? Infinity;
  const recentStart = recent[0]?.[0] ?? -Infinity;
  const last = recent.at(-1)?.[0] ?? 0;
  return {
    years: lived.length,
    warmer: lived.filter(([, anomaly]) => anomaly > 0).length,
    hottest: hottest.filter(([year]) => year >= birthYear).length,
    childhood:
      childhoodEnd < recentStart
        ? {
            period: [birthYear, childhoodEnd],
            recent: [recentStart, last],
            difference: mean(recent) - mean(childhood),
          }
        : null,
  };
}
