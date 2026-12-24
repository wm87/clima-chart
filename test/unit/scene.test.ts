import assert from "node:assert/strict";
import { test } from "node:test";
import { frame, project, viewProjection } from "../../src/scene/camera.ts";
import { Field, isInGermany, toGround, toPosition } from "../../src/scene/field.ts";

const HAMBURG = { lat: 53.55, lon: 10.0 };
const MUNICH = { lat: 48.14, lon: 11.58 };
const HELGOLAND = { lat: 54.175, lon: 7.892 };

test("knows which places are in Germany", () => {
  for (const place of [HAMBURG, MUNICH, { lat: 54.4, lon: 13.4 }]) assert.ok(isInGermany(place));
  for (const place of [
    { lat: 48.21, lon: 16.37 },
    { lat: 48.86, lon: 2.35 },
    { lat: 50.09, lon: 14.42 },
  ]) {
    assert.equal(isInGermany(place), false);
  }
});

test("projects positions to kilometres and back", () => {
  const [north, south] = [toGround(HAMBURG), toGround(MUNICH)];
  // Entfernung Hamburg–München: rund 612 km
  assert.ok(Math.abs(Math.hypot(north.x - south.x, north.z - south.z) - 612) < 6);
  const position = toPosition(north);
  assert.ok(Math.abs(position.lat - HAMBURG.lat) < 1e-9);
  assert.ok(Math.abs(position.lon - HAMBURG.lon) < 1e-9);
});

test("covers Germany with columns and gives small islands their own", () => {
  const field = new Field([HAMBURG, HELGOLAND], 20);
  // Eine Wabe mit 20 km Abstand bedeckt 346 km², Deutschland hat rund 357.600 km²
  assert.ok(Math.abs(field.cells.length - 1033) < 30, String(field.cells.length));
  const island = field.cells[field.stationCells[1] ?? -1];
  assert.ok(island);
  assert.equal(isInGermany(toPosition(island)), false);
  assert.ok(field.cells.every(({ neighbours }) => neighbours.length <= 6));
  assert.ok(field.cells.some(({ neighbours }) => neighbours.length === 6));
});

test("estimates columns mostly from nearby stations", () => {
  const field = new Field([HAMBURG, MUNICH], 20);
  const values = field.interpolate([2, -1]);
  const at = (station: number) => values[field.stationCells[station] ?? -1] ?? NaN;
  assert.ok(at(0) > 1.9 && at(0) <= 2);
  assert.ok(at(1) < -0.9 && at(1) >= -1);
  assert.ok(values.every((value) => value >= -1 && value <= 2));
  // Fehlende Werte zählen nicht als 0
  assert.ok(field.interpolate([null, 1.5]).every((value) => Math.abs(value - 1.5) < 1e-6));
  assert.ok(field.interpolate([null, null]).every((value) => value === 0));
});

test("frames the model inside the requested region", () => {
  const points: (readonly [x: number, y: number, z: number])[] = [
    [-300, 0, -430],
    [300, 90, -430],
    [-300, 90, 430],
    [300, 0, 430],
  ];
  const region = { left: -0.9, right: 0.9, bottom: -0.95, top: 0.7 };
  const base = { azimuth: -0.3, tilt: 0.86 };
  for (const aspect of [0.6, 1, 2.2]) {
    const { distance, shift } = frame(base, points, aspect, region);
    const matrix = viewProjection({ ...base, distance, target: { x: 0, z: 0 } }, aspect, shift);
    for (const point of points) {
      const { x, y } = project(matrix, ...point);
      assert.ok(x > -0.905 && x < 0.905, `x ${x}`);
      assert.ok(y > -0.955 && y < 0.705, `y ${y}`);
    }
  }
});

test("looks north with east on the right", () => {
  const view = { azimuth: 0, tilt: 0.9, distance: 2000, target: { x: 0, z: 0 } };
  const matrix = viewProjection(view, 1, [0, 0]);
  const center = project(matrix, 0, 0, 0);
  assert.ok(Math.abs(center.x) < 1e-6 && Math.abs(center.y) < 1e-6);
  assert.ok(project(matrix, 100, 0, 0).x > 0);
  assert.ok(project(matrix, 0, 0, -100).y > 0);
  assert.ok(project(matrix, 0, 100, 0).y > 0);
  assert.ok(project(matrix, 0, 0, 100).depth < center.depth);
});
