import assert from "node:assert/strict";
import { test } from "node:test";
import type { Station } from "../../src/domain/catalog.ts";
import {
  fillMissingYears,
  parseSeries,
  parseValue,
  temperatureExtremes,
} from "../../src/domain/series.ts";
import { describeSeries, formatElevation, formatValue } from "../../src/ui/format.ts";

test("parses normalized rows, German decimals and missing values", () => {
  assert.deepEqual(parseSeries("00123;1990;1,5;755.2\r\n00123;1991;k.A.;-999\r\n"), [
    { year: 1990, temperature: 1.5, precipitation: 755.2 },
    { year: 1991, temperature: null, precipitation: null },
  ]);
});

test("skips headers and malformed rows and sorts by year", () => {
  const csv = "ID;JAHR;T;N\n1;2002;8;600\nkaputt;jahr;7;500\n1;2003;9\n1;2001;7;500\n\n";
  assert.deepEqual(
    parseSeries(csv).map((record) => record.year),
    [2001, 2002],
  );
  assert.deepEqual(parseSeries(""), []);
});

test("treats sentinels and non-finite numbers as missing", () => {
  for (const raw of [undefined, "", "k.A.", "NA", "NaN", "null", "-999", "-999.0", "Infinity"]) {
    assert.equal(parseValue(raw), null);
  }
  assert.equal(parseValue("-12,4"), -12.4);
});

test("fills missing years so that the time axis is even", () => {
  const records = parseSeries("1;1989;8;600\n1;1992;9;700\n");
  assert.deepEqual(
    fillMissingYears(records).map(({ year, temperature }) => [year, temperature]),
    [
      [1989, 8],
      [1990, null],
      [1991, null],
      [1992, 9],
    ],
  );
  assert.deepEqual(fillMissingYears([]), []);
});

test("describes a series for screen readers", () => {
  const station: Station = {
    id: "00001",
    name: "Aach",
    state: "Baden-Württemberg",
    elevation: 1478,
    lat: 47,
    lon: 8,
    file: "a.csv",
  };
  const records = parseSeries("1;1990;7.25;600\n1;1991;k.A.;700\n1;1992;9;k.A.\n");
  assert.equal(temperatureExtremes(records)?.max.year, 1992);
  assert.equal(
    describeSeries(station, records),
    "Jahresdiagramm für Aach, 1990–1992. Jahresmitteltemperatur zwischen 7,3 °C (1990) und 9,0 °C (1992). Alle Werte stehen in der Tabelle darunter.",
  );
  assert.equal(formatElevation(station), "1.478 m ü. NHN");
  assert.equal(formatValue(null, "mm"), "k. A.");
});
