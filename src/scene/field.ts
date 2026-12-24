import type { Position } from "../domain/geo.ts";
import { GERMANY_OUTLINE, type Ring } from "./outline.ts";

/** Punkt auf der Modellfläche in Kilometern: x nach Osten, z nach Süden. */
export interface GroundPoint {
  x: number;
  z: number;
}

export interface Cell extends GroundPoint {
  /** Indizes der angrenzenden Säulen, höchstens sechs. */
  neighbours: number[];
}

/** Bezugspunkt der Projektion, nahe der geografischen Mitte Deutschlands. */
const CENTER: Position = { lat: 51.16, lon: 10.45 };
const KM_PER_DEGREE = 111.2;
const KM_PER_DEGREE_LON = KM_PER_DEGREE * Math.cos((CENTER.lat * Math.PI) / 180);
const ROW_RATIO = Math.sqrt(3) / 2;
/** Innerhalb dieses Abstands gelten Stationen als gleich nah; das glättet einzelne Ausreißer. */
const SMOOTHING_KM = 24;

export function toGround({ lat, lon }: Position): GroundPoint {
  return { x: (lon - CENTER.lon) * KM_PER_DEGREE_LON, z: (CENTER.lat - lat) * KM_PER_DEGREE };
}

export function toPosition({ x, z }: GroundPoint): Position {
  return { lat: CENTER.lat - z / KM_PER_DEGREE, lon: CENTER.lon + x / KM_PER_DEGREE_LON };
}

function inRing(ring: Ring, { lat, lon }: Position): boolean {
  let inside = false;
  let [previousLon, previousLat] = ring.at(-1) ?? [0, 0];
  for (const [nextLon, nextLat] of ring) {
    const crosses = nextLat > lat !== previousLat > lat;
    if (
      crosses &&
      lon < ((previousLon - nextLon) * (lat - nextLat)) / (previousLat - nextLat) + nextLon
    ) {
      inside = !inside;
    }
    [previousLon, previousLat] = [nextLon, nextLat];
  }
  return inside;
}

export function isInGermany(position: Position): boolean {
  return GERMANY_OUTLINE.some((ring) => inRing(ring, position));
}

/** Deutschland als Wabenraster und die daraus geschätzte Verteilung der Messwerte. */
export class Field {
  readonly cells: readonly Cell[];
  /** Säule, in der die jeweilige Station steht. */
  readonly stationCells: readonly number[];
  readonly #weights: Float32Array;
  readonly #stations: number;

  constructor(stations: readonly Position[], pitch: number) {
    const rowHeight = pitch * ROW_RATIO;
    const taken = new Map<string, number>();
    const cells: Cell[] = [];
    const slot = ({ x, z }: GroundPoint): [number, number] => {
      const row = Math.round(z / rowHeight);
      return [Math.round(x / pitch - (row & 1) / 2), row];
    };
    const add = (column: number, row: number): number => {
      const key = `${column}/${row}`;
      const existing = taken.get(key);
      if (existing !== undefined) return existing;
      cells.push({ x: (column + (row & 1) / 2) * pitch, z: row * rowHeight, neighbours: [] });
      taken.set(key, cells.length - 1);
      return cells.length - 1;
    };

    const outline = GERMANY_OUTLINE.flat().map(([lon, lat]) => slot(toGround({ lat, lon })));
    const columns = outline.map(([column]) => column);
    const rows = outline.map(([, row]) => row);
    for (let row = Math.min(...rows); row <= Math.max(...rows); row++) {
      for (let column = Math.min(...columns); column <= Math.max(...columns); column++) {
        const center = { x: (column + (row & 1) / 2) * pitch, z: row * rowHeight };
        if (isInGermany(toPosition(center))) add(column, row);
      }
    }
    // Stationen auf kleinen Inseln wie Helgoland erhalten eine eigene Säule
    const ground = stations.map(toGround);
    this.stationCells = ground.map((point) => add(...slot(point)));

    for (const [key, index] of taken) {
      const [column = 0, row = 0] = key.split("/").map(Number);
      const shift = row & 1;
      const around = [
        [column - 1, row],
        [column + 1, row],
        [column - 1 + shift, row - 1],
        [column + shift, row - 1],
        [column - 1 + shift, row + 1],
        [column + shift, row + 1],
      ];
      cells[index]?.neighbours.push(
        ...around.flatMap(([c = 0, r = 0]) => taken.get(`${c}/${r}`) ?? []),
      );
    }
    this.cells = cells;
    this.#stations = stations.length;
    this.#weights = new Float32Array(cells.length * stations.length);
    // Über eine Million Paare: einfache Schleifen über Zahlen statt über Objekte
    ground.forEach(({ x, z }, station) => {
      for (let cell = 0, at = station; cell < cells.length; cell++, at += stations.length) {
        const east = (cells[cell]?.x ?? 0) - x;
        const south = (cells[cell]?.z ?? 0) - z;
        const distance = east * east + south * south + SMOOTHING_KM * SMOOTHING_KM;
        this.#weights[at] = 1e6 / (distance * distance);
      }
    });
  }

  /**
   * Schätzt den Wert jeder Säule aus den Stationen, nahe zählen mehr als entfernte.
   * Ohne einen einzigen Messwert ist das Ergebnis überall 0.
   */
  interpolate(values: readonly (number | null)[]): Float32Array {
    const active = values.flatMap((value, index) => (value === null ? [] : [index]));
    const indices = Uint16Array.from(active);
    const measured = Float32Array.from(active, (index) => values[index] ?? 0);
    const result = new Float32Array(this.cells.length);
    for (let cell = 0, row = 0; cell < result.length; cell++, row += this.#stations) {
      let sum = 0;
      let total = 0;
      for (let entry = 0; entry < indices.length; entry++) {
        const weight = this.#weights[row + (indices[entry] ?? 0)] ?? 0;
        sum += weight * (measured[entry] ?? 0);
        total += weight;
      }
      result[cell] = total > 0 ? sum / total : 0;
    }
    return result;
  }
}
