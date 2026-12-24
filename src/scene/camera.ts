/** Spaltenweise gespeicherte 4×4-Matrix, wie WebGL sie erwartet. */
export type Matrix = Float32Array;

export interface View {
  /** Drehung um die Hochachse im Bogenmaß; 0 blickt nach Norden. */
  azimuth: number;
  /** Neigung über der Fläche im Bogenmaß; π/2 blickt senkrecht nach unten. */
  tilt: number;
  distance: number;
  /** Punkt auf der Modellfläche, um den sich die Kamera dreht. */
  target: { x: number; z: number };
}

export interface ScreenPoint {
  /** Von −1 (links, unten) bis 1 (rechts, oben). */
  x: number;
  y: number;
  /** Abstand zur Kamera. */
  depth: number;
}

/** Lange Brennweite, damit das Modell kaum perspektivisch verzerrt. */
const FIELD_OF_VIEW = (24 * Math.PI) / 180;
const NEAR = 100;
const FAR = 8000;

/** Blick auf das Modell; `shift` verschiebt das Bild in Bildschirmeinheiten. */
export function viewProjection(view: View, aspect: number, shift: readonly number[]): Matrix {
  const { azimuth, tilt, distance, target } = view;
  const [sinA, cosA] = [Math.sin(azimuth), Math.cos(azimuth)];
  const [sinT, cosT] = [Math.sin(tilt), Math.cos(tilt)];
  // Achsen der Kamera: rechts, oben und entgegen der Blickrichtung
  const right = [cosA, 0, -sinA];
  const up = [-sinA * sinT, cosT, -cosA * sinT];
  const back = [sinA * cosT, sinT, cosA * cosT];
  const focal = 1 / Math.tan(FIELD_OF_VIEW / 2);
  const depthScale = (FAR + NEAR) / (NEAR - FAR);
  const depthOffset = (2 * FAR * NEAR) / (NEAR - FAR);
  const along = (axis: readonly number[]) =>
    -((axis[0] ?? 0) * target.x + (axis[2] ?? 0) * target.z);
  const [shiftX = 0, shiftY = 0] = shift;

  const matrix = new Float32Array(16);
  for (let column = 0; column < 4; column++) {
    const last = column === 3;
    const viewX = last ? along(right) : (right[column] ?? 0);
    const viewY = last ? along(up) : (up[column] ?? 0);
    const viewZ = last ? along(back) - distance : (back[column] ?? 0);
    matrix[column * 4] = (focal / aspect) * viewX - shiftX * viewZ;
    matrix[column * 4 + 1] = focal * viewY - shiftY * viewZ;
    matrix[column * 4 + 2] = depthScale * viewZ + (last ? depthOffset : 0);
    matrix[column * 4 + 3] = -viewZ;
  }
  return matrix;
}

export function project(matrix: Matrix, x: number, y: number, z: number): ScreenPoint {
  const row = (index: number) =>
    (matrix[index] ?? 0) * x +
    (matrix[index + 4] ?? 0) * y +
    (matrix[index + 8] ?? 0) * z +
    (matrix[index + 12] ?? 0);
  const depth = row(3);
  return { x: row(0) / depth, y: row(1) / depth, depth };
}

export interface Region {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

export interface Framing {
  distance: number;
  /** Verschiebung des Bildes nach rechts und oben. */
  shift: [x: number, y: number];
}

/** Wählt Abstand und Bildverschiebung so, dass alle Punkte den Bereich ausfüllen. */
export function frame(
  view: Omit<View, "distance" | "target">,
  points: readonly (readonly [x: number, y: number, z: number])[],
  aspect: number,
  region: Region,
): Framing {
  const target = { x: 0, z: 0 };
  let [near, far] = [600, 6000];
  let shift: [number, number] = [0, 0];
  for (let step = 0; step < 16; step++) {
    const distance = (near + far) / 2;
    const matrix = viewProjection({ ...view, distance, target }, aspect, [0, 0]);
    const screen = points.map((point) => project(matrix, ...point));
    const horizontal = screen.map(({ x }) => x);
    const vertical = screen.map(({ y }) => y);
    const [left, right] = [Math.min(...horizontal), Math.max(...horizontal)];
    const [bottom, top] = [Math.min(...vertical), Math.max(...vertical)];
    shift = [
      (region.left + region.right - left - right) / 2,
      (region.bottom + region.top - bottom - top) / 2,
    ];
    const tooWide = right - left > region.right - region.left;
    const tooHigh = top - bottom > region.top - region.bottom;
    if (tooWide || tooHigh) near = distance;
    else far = distance;
  }
  return { distance: far, shift };
}
