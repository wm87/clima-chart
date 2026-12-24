import assert from "node:assert/strict";
import { test } from "node:test";
import { distanceKm, nearestComparable } from "../../src/domain/geo.ts";
import {
  decadeMeans,
  extremes,
  nationalWarming,
  periodMean,
  stationWarming,
  stripeValues,
} from "../../src/domain/insights.ts";
import {
  continueComparison,
  comparisonWord,
  describeDifference,
  describeSeries,
  formatDistance,
} from "../../src/ui/format.ts";
import { stripeColor } from "../../src/ui/stripes.ts";
import { goldberg, series } from "./fixtures.ts";

const BASELINE = [1961, 1990] as const;
const warming = series(1951, 2020, (year) => (year > 2010 ? 10 : 8));

test("compares the latest decade with the baseline", () => {
  assert.deepEqual(stationWarming(warming, BASELINE), { recent: [2011, 2020], difference: 2 });
});

test("makes no comparison without sufficient or independent data", () => {
  const short = series(1980, 2020, () => 8);
  const closed = series(1951, 1995, () => 8);
  const sparse = series(1951, 2020, (year) => (year > 2010 && year % 2 === 0 ? null : 8));
  for (const records of [[], short, closed, sparse]) {
    assert.equal(stationWarming(records, BASELINE), null);
  }
  assert.equal(periodMean(short, BASELINE), null);
});

test("averages the last ten national anomalies", () => {
  const anomalies = Array.from({ length: 20 }, (_, i) => [2006 + i, i < 10 ? 0 : 1.9] as const);
  const result = nationalWarming(anomalies);
  assert.deepEqual(result?.recent, [2016, 2025]);
  assert.equal(result.difference.toFixed(1), "1.9");
  assert.equal(nationalWarming(anomalies.slice(0, 5)), null);
});

test("finds record years and prefers the latest on a tie", () => {
  const records = series(2000, 2003, (year) => [9, 7, null, 9][year - 2000] ?? null);
  assert.deepEqual(extremes(records, "temperature"), {
    min: { year: 2001, value: 7 },
    max: { year: 2003, value: 9 },
  });
  assert.equal(
    extremes(
      series(2000, 2001, () => null),
      "temperature",
    ),
    null,
  );
});

test("calculates decade means only from enough values", () => {
  const means = decadeMeans(series(2001, 2012, (year) => year - 2000));
  assert.deepEqual(means.slice(0, 7), Array(7).fill(null));
  assert.equal(means[9], 5.5);
  assert.equal(means[11], 7.5);
});

test("falls back to the station mean when the baseline is missing", () => {
  const { usesBaseline, stripes } = stripeValues(
    series(2000, 2001, (year) => year - 1992),
    BASELINE,
  );
  assert.equal(usesBaseline, false);
  assert.deepEqual(stripes, [
    { year: 2000, anomaly: -0.5 },
    { year: 2001, anomaly: 0.5 },
  ]);
});

test("colours stripes from blue to red with a neutral centre", () => {
  assert.equal(stripeColor(-9), "#08306b");
  assert.equal(stripeColor(0), "#e9eef2");
  assert.equal(stripeColor(9), "#67000d");
  assert.equal(stripeColor(null), "#33434f");
});

test("finds the nearest comparable station", () => {
  const closer = { ...goldberg, id: "2", lat: 54.0, warming: null };
  const rostock = { lat: 54.09, lon: 12.1 };
  const nearest = nearestComparable([closer, goldberg], rostock);
  assert.equal(nearest?.station, goldberg);
  assert.equal(Math.round(nearest.kilometers), 54);
  assert.equal(nearestComparable([closer], rostock), null);
  assert.equal(distanceKm(rostock, rostock), 0);
});

test("puts results into plain language", () => {
  const nbsp = "\u00a0";
  const dash = "\u2060–\u2060";
  assert.equal(describeDifference(1.94), `1,9${nbsp}°C wärmer`);
  assert.equal(describeDifference(-1.6), `1,6${nbsp}°C kälter`);
  assert.equal(describeDifference(0.04), "genauso warm");
  assert.equal(comparisonWord(-0.04), "wie");
  assert.equal(comparisonWord(0.05), "als");
  assert.equal(
    continueComparison({ recent: [2016, 2025], difference: 1.9 }, BASELINE, "hier"),
    `war es hier 2016${dash}2025 im Mittel als 1961${dash}1990.`,
  );
  assert.equal(formatDistance(0.4), `weniger als 1${nbsp}km`);
  assert.equal(
    describeSeries(
      goldberg,
      series(2000, 2001, (year) => (year === 2000 ? -0.5 : 9)),
    ),
    `Temperaturverlauf für Goldberg, 2000${dash}2001. Jahresmittel zwischen −0,5${nbsp}°C (2000) und 9,0${nbsp}°C (2001). Alle Werte stehen in der Tabelle darunter.`,
  );
});
