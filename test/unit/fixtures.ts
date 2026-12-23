import type { Station } from "../../src/domain/catalog.ts";
import type { YearRecord } from "../../src/domain/series.ts";

export const goldberg: Station = {
  id: "01694",
  name: "Goldberg",
  state: "Mecklenburg-Vorpommern",
  elevation: 59,
  lat: 53.606,
  lon: 12.103,
  file: "produkt_klima_jahr_19470101_20251231_01694.csv",
  period: [1947, 2025],
  comparable: true,
};

/** Messreihe mit gleichbleibender Temperatur und einzelnen Abweichungen davon. */
export function series(
  first: number,
  last: number,
  temperature: (year: number) => number | null,
): YearRecord[] {
  return Array.from({ length: last - first + 1 }, (_, offset) => ({
    year: first + offset,
    temperature: temperature(first + offset),
    precipitation: 600 + offset,
  }));
}
