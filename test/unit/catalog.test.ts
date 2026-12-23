import assert from "node:assert/strict";
import { test } from "node:test";
import { findNamesake, findStation, parseCatalog, type Station } from "../../src/domain/catalog.ts";
import { goldberg } from "./fixtures.ts";

const closed: Station = { ...goldberg, id: "01693", file: null, period: null, comparable: false };
const aach: Station = { ...goldberg, id: "00001", name: "Aach", elevation: null };
const climate = {
  baseline: [1961, 1990],
  stations: 424,
  anomalies: [
    [1881, -0.92],
    [1882, 0.1],
  ],
};
const valid = {
  version: 2,
  generatedAt: "2026-12-23T13:00:00+00:00",
  climate,
  stations: [goldberg, closed],
};

test("accepts a valid catalog", () => {
  const catalog = parseCatalog(valid);
  assert.equal(catalog.generatedAt.toISOString(), "2026-12-23T13:00:00.000Z");
  assert.deepEqual(catalog.stations, [goldberg, closed]);
  assert.deepEqual(catalog.climate, climate);
});

test("rejects catalogs the application cannot display", () => {
  const broken: unknown[] = [
    null,
    [],
    { ...valid, version: 1 },
    { ...valid, generatedAt: "gestern" },
    { ...valid, climate: undefined },
    { ...valid, climate: { ...climate, anomalies: [[1881]] } },
    { ...valid, stations: [] },
    { ...valid, stations: [{ ...goldberg, lat: "53" }] },
    { ...valid, stations: [{ ...goldberg, period: [1947] }] },
  ];
  for (const input of broken) assert.throws(() => parseCatalog(input), TypeError);
});

test("finds stations meant explicitly by label or short id", () => {
  const stations = [closed, goldberg, aach];
  assert.equal(findStation(stations, " goldberg (01693) "), closed);
  assert.equal(findStation(stations, "1693"), closed);
  for (const query of ["Goldberg", "01694", "Rostock", "  "]) {
    assert.equal(
      findStation(stations, query),
      null,
      "leaves names and postcodes to other searches",
    );
  }
});

test("finds stations named like a place and prefers comparable ones", () => {
  assert.equal(findNamesake([closed, goldberg, aach], "GOLDBERG "), goldberg);
  assert.equal(findNamesake([closed], "Goldberg"), closed);
  assert.equal(findNamesake([goldberg], "Gold"), null);
});
