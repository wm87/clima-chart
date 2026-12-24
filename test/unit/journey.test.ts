import assert from "node:assert/strict";
import { test } from "node:test";
import type { YearAnomaly } from "../../src/domain/catalog.ts";
import { warmingRank } from "../../src/domain/catalog.ts";
import { anomalyIn, countMeasuring, parseHistory } from "../../src/domain/history.ts";
import { describeLife, findMoments, lastCoolerYear } from "../../src/domain/moments.ts";
import { noteFrequency } from "../../src/journey/sound.ts";
import { goldberg } from "./fixtures.ts";

const other = { ...goldberg, id: "00001", warming: 1.2 };

function anomalies(first: number, last: number, value: (year: number) => number): YearAnomaly[] {
  return Array.from({ length: last - first + 1 }, (_, i) => [first + i, value(first + i)] as const);
}

test("assigns history to stations and keeps gaps", () => {
  const input = { version: 3, stations: { "01694": [1947, [-9, null, 12]], "09999": [1900, [1]] } };
  const [history, ...rest] = parseHistory(input, [goldberg, other]);
  assert.ok(history);
  assert.equal(rest.length, 0);
  assert.equal(history.station, goldberg);
  assert.deepEqual(
    [1946, 1947, 1948, 1949, 1950].map((year) => anomalyIn(history, year)),
    [null, -0.9, null, 1.2, null],
  );
  assert.equal(countMeasuring([history], 1949), 1);
  assert.equal(countMeasuring([history], 1948), 0);
});

test("rejects unknown history formats", () => {
  for (const input of [
    null,
    { version: 2, stations: {} },
    { version: 3 },
    { version: 3, stations: { "01694": [1947, ["kalt"]] } },
  ]) {
    assert.throws(() => parseHistory(input, [goldberg]), TypeError);
  }
});

test("finds the turning points in the data", () => {
  const values: Record<number, number> = { 1940: -1.6, 1996: -0.9, 2010: -0.4, 2024: 2.7 };
  const years = anomalies(1881, 2025, (year) => values[year] ?? (year < 1990 ? 0.1 : 1));
  const measuring = (year: number) => (year === 1945 ? 67 : 160);
  assert.deepEqual(findMoments(years, measuring), [
    { year: 1881, kind: "start" },
    { year: 1940, kind: "coldest" },
    { year: 1945, kind: "collapse" },
    { year: 2010, kind: "lastCooler" },
    { year: 2024, kind: "warmest" },
  ]);
  assert.deepEqual(findMoments([], measuring), []);
  assert.equal(lastCoolerYear(anomalies(2000, 2005, () => 1)), null);
});

test("puts a life into context", () => {
  const years = anomalies(1881, 2025, (year) => (year < 1991 ? -0.1 : year < 2016 ? 0.8 : 1.9));
  const life = describeLife(years, 1981);
  assert.equal(life.years, 45);
  assert.equal(life.warmer, 35);
  assert.equal(life.hottest, 10);
  assert.deepEqual(life.childhood?.period, [1981, 1990]);
  assert.deepEqual(life.childhood.recent, [2016, 2025]);
  assert.equal(life.childhood.difference.toFixed(2), "2.00");
});

test("compares childhood only once it is over before the latest decade", () => {
  const years = anomalies(1881, 2025, () => 1);
  assert.ok(describeLife(years, 2006).childhood);
  assert.equal(describeLife(years, 2007).childhood, null);
  assert.equal(describeLife(years, 2025).years, 1);
});

test("ranks stations by warming", () => {
  const without = { ...goldberg, id: "00002", warming: null };
  const stations = [goldberg, other, without];
  assert.deepEqual(warmingRank(stations, goldberg), { rank: 1, total: 2 });
  assert.deepEqual(warmingRank(stations, other), { rank: 2, total: 2 });
  assert.equal(warmingRank(stations, without), null);
});

test("turns warmer years into higher notes", () => {
  assert.equal(noteFrequency(-9), 110);
  assert.equal(noteFrequency(9).toFixed(0), "784");
  assert.ok(noteFrequency(1) > noteFrequency(0));
});
