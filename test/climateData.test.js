import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeStationId,
  parseMissingOrNumber,
  parseStationCsv,
  stationIdFromFilename
} from "../src/js/climateData.js";

test("parses normalized DWD rows and German decimal separators", () => {
  const series = parseStationCsv(
    "00123;1990;1,5;755,2\r\n00123;1991;-999;null\r\n00123;1992;NA;-999.0"
  );

  assert.deepEqual(series, {
    stationId: "00123",
    years: ["1990", "1991", "1992"],
    temperatures: [1.5, null, null],
    precipitation: [755.2, null, null]
  });
});

test("skips headers, malformed rows, and invalid years", () => {
  const series = parseStationCsv(
    "STATIONS_ID;JAHR;TEMPERATUR;NIEDERSCHLAG\n" +
      "123;2001;8.2;640\n" +
      "bad;year;7;500\n" +
      "123;2002;9.1"
  );

  assert.deepEqual(series, {
    stationId: "00123",
    years: ["2001"],
    temperatures: [8.2],
    precipitation: [640]
  });
});

test("returns an empty series for empty input and rejects non-text input", () => {
  assert.deepEqual(parseStationCsv(" \r\n"), {
    stationId: "",
    years: [],
    temperatures: [],
    precipitation: []
  });
  assert.throws(() => parseStationCsv(null), TypeError);
});

test("normalizes station identifiers and extracts them from CSV filenames", () => {
  assert.equal(normalizeStationId(" 123 "), "00123");
  assert.equal(normalizeStationId("station"), "");
  assert.equal(stationIdFromFilename("produkt_klima_jahr_18810101_20251231_00123.csv"), "00123");
  assert.equal(stationIdFromFilename("station_00123.CSV  "), "00123");
  assert.equal(stationIdFromFilename("station_00123.txt"), "");
});

test("treats DWD missing sentinels and non-finite numbers as unavailable", () => {
  for (const value of ["", "k.A.", "NA", "NaN", "null", "-999", "-999.0", "Infinity"]) {
    assert.equal(parseMissingOrNumber(value), null);
  }
  assert.equal(parseMissingOrNumber("-12,4"), -12.4);
});
