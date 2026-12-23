import assert from "node:assert/strict";
import { test } from "node:test";
import { fillMissingYears, parseSeries, parseValue, toCsv } from "../../src/domain/series.ts";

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

test("exports values with header and decimal comma", () => {
  assert.equal(
    toCsv(parseSeries("1;1990;7.25;600\n1;1991;k.A.;700.5\n")),
    "Jahr;Temperatur in °C;Niederschlag in mm\r\n1990;7,25;600\r\n1991;;700,5\r\n",
  );
});
