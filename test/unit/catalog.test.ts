import assert from "node:assert/strict";
import { test } from "node:test";
import { findStation, parseCatalog, type Station } from "../../src/domain/catalog.ts";

const goldberg: Station = {
  id: "01694",
  name: "Goldberg",
  state: "Mecklenburg-Vorpommern",
  elevation: 59,
  lat: 53.606,
  lon: 12.103,
  file: "produkt_klima_jahr_19470101_20251231_01694.csv",
};
const goldbergWithoutData: Station = { ...goldberg, id: "01693", file: null };
const aach: Station = { ...goldberg, id: "00001", name: "Aach", elevation: null };

const valid = { version: 1, generatedAt: "2026-12-23T13:00:00+00:00", stations: [goldberg, aach] };

test("accepts a valid catalog", () => {
  const catalog = parseCatalog(valid);
  assert.equal(catalog.generatedAt.toISOString(), "2026-12-23T13:00:00.000Z");
  assert.deepEqual(catalog.stations, [goldberg, aach]);
});

test("rejects catalogs the application cannot display", () => {
  const broken: unknown[] = [
    null,
    [],
    { ...valid, version: 2 },
    { ...valid, generatedAt: "gestern" },
    { ...valid, stations: [] },
    { ...valid, stations: [{ ...goldberg, lat: "53" }] },
  ];
  for (const input of broken) assert.throws(() => parseCatalog(input), TypeError);
});

test("finds stations by label, id and name prefix", () => {
  const stations = [goldbergWithoutData, goldberg, aach];
  assert.equal(findStation(stations, " goldberg (01694) "), goldberg);
  assert.equal(findStation(stations, "1693"), goldbergWithoutData);
  assert.equal(findStation(stations, "gold"), goldberg, "prefers stations with data");
  assert.equal(findStation(stations, "Zugspitze"), null);
  assert.equal(findStation(stations, "  "), null);
});
