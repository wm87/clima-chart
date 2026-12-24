import type { Station } from "../domain/catalog.ts";
import { nearestStation, type Position } from "../domain/geo.ts";
import { anomalyIn, type StationHistory } from "../domain/history.ts";
import { STRIPE_COLORS, STRIPE_SCALE } from "../ui/stripes.ts";
import { frame, project, viewProjection, type Framing, type Matrix, type View } from "./camera.ts";
import { Field, toGround, toPosition } from "./field.ts";
import { GERMANY_OUTLINE } from "./outline.ts";
import { columnHeight, Renderer } from "./renderer.ts";

export interface SceneOptions {
  canvas: HTMLCanvasElement;
  /** Bereich, in dem die Maus das Modell leicht mitbewegt. */
  surroundings: HTMLElement;
  /** Markiert die gewählte Station und folgt ihr im Bild. */
  pin: HTMLElement;
  /** Beschriftung der Säule unter dem Zeiger. */
  tooltip: HTMLElement;
  histories: readonly StationHistory[];
  /** Text zur Station; `year` ist `null` für das jüngste Jahrzehnt. */
  describe: (station: Station, year: number | null, anomaly: number) => string;
  onSelect: (station: Station) => void;
}

const BASE_AZIMUTH = -0.3;
const BASE_TILT = 0.86;
const PARALLAX_AZIMUTH = 0.11;
const PARALLAX_TILT = 0.05;
const RADIANS_PER_PIXEL = 0.006;
const DRAG_THRESHOLD_PX = 6;
/** Bereich des Bildes für das Modell. Mit Jahreszahl rückt es nach unten, damit sie lesbar bleibt. */
const REGION = { left: -0.96, right: 0.96, bottom: -0.96, top: 0.97 };
const REGION_BELOW_YEAR = { ...REGION, top: 0.74 };
const FOCUS_DISTANCE = 0.52;
const COLUMN_GAP = 0.93;
/** Kleine Bilder erhalten gröbere Säulen, damit sie einzeln erkennbar bleiben. */
const PITCH_KM = { small: 12.5, large: 9.5 };
const SMALL_HEIGHT_PX = 480;

/** Eigenfrequenz der gedämpften Bewegung; glättet schnelle Wechsel von Jahr zu Jahr. */
const SPRING = 6.5;
const CAMERA_RATE = 3.2;
const LIGHT_RATE = 7;
const GROWTH_SECONDS = 1.9;
const MAX_STEP_SECONDS = 1 / 30;
const AT_REST = 0.003;
const SLOW_FRAME_SECONDS = 1 / 28;
const SLOW_FRAMES = 24;
const MAX_PIXEL_RATIO = 2;

/** Deutschland als bewegliches Relief: Höhe und Farbe jeder Säule zeigen die Abweichung. */
export class GermanyScene {
  readonly #options: SceneOptions;
  readonly #canvas: HTMLCanvasElement;
  readonly #gl: WebGL2RenderingContext;
  readonly #field: Field;
  readonly #radius: number;
  readonly #pitch: number;
  readonly #stations: readonly Station[];
  readonly #lightGround: readonly { x: number; z: number }[];
  readonly #motion = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  #renderer: Renderer;

  readonly #values: Float32Array;
  readonly #velocities: Float32Array;
  readonly #columns: Float32Array;
  readonly #lights: Float32Array;
  #targets: Float32Array;
  #anomalies: readonly (number | null)[] = [];
  #year: number | null = null;

  #view: View = { azimuth: BASE_AZIMUTH, tilt: BASE_TILT, distance: 1800, target: { x: 0, z: 0 } };
  #framings: Record<"today" | "year", Framing> = {
    today: { distance: 1800, shift: [0, 0] },
    year: { distance: 1800, shift: [0, 0] },
  };
  #shift: [x: number, y: number] = [0, 0];
  #zoom = 0;
  #matrix: Matrix = new Float32Array(16);
  #focus: Station | null = null;
  #userAzimuth = 0;
  #pointer = { x: 0, y: 0 };
  #hovered = -1;

  #growth = 0;
  #growing = false;
  #visible = true;
  #frame = 0;
  #lastFrame = 0;
  #pixelRatio = Math.min(devicePixelRatio, MAX_PIXEL_RATIO);
  #slowFrames = 0;

  /** Liefert `null`, wenn der Browser kein WebGL 2 anbietet. */
  static create(options: SceneOptions): GermanyScene | null {
    if (!("WebGL2RenderingContext" in window)) return null;
    const gl = options.canvas.getContext("webgl2", { antialias: true, alpha: true });
    return gl ? new GermanyScene(options, gl) : null;
  }

  private constructor(options: SceneOptions, gl: WebGL2RenderingContext) {
    const { canvas, histories } = options;
    this.#options = options;
    this.#canvas = canvas;
    this.#gl = gl;
    this.#stations = histories.map(({ station }) => station);
    this.#lightGround = this.#stations.map(toGround);
    this.#pitch = canvas.clientHeight < SMALL_HEIGHT_PX ? PITCH_KM.small : PITCH_KM.large;
    this.#radius = (this.#pitch / Math.sqrt(3)) * COLUMN_GAP;
    this.#field = new Field(this.#stations, this.#pitch);
    const count = this.#field.cells.length;
    this.#values = new Float32Array(count);
    this.#velocities = new Float32Array(count);
    this.#targets = new Float32Array(count);
    this.#columns = new Float32Array(count * 2);
    this.#lights = new Float32Array(this.#stations.length * 4);
    this.#renderer = this.#createRenderer();

    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      cancelAnimationFrame(this.#frame);
      this.#frame = 0;
    });
    canvas.addEventListener("webglcontextrestored", () => {
      this.#renderer = this.#createRenderer();
      this.#request();
    });
    new ResizeObserver(() => {
      this.#resize();
    }).observe(canvas);
    new IntersectionObserver(([entry]) => {
      this.#visible = entry?.isIntersecting ?? true;
      if (!this.#visible) this.overview();
      this.#request();
    }).observe(canvas);
    this.#listen();
    this.#resize();
  }

  /** Wahr, wenn das Modell mindestens zur Hälfte zu sehen ist. */
  get isInView(): boolean {
    const { top, bottom, height } = this.#canvas.getBoundingClientRect();
    return Math.min(bottom, innerHeight) - Math.max(top, 0) > height / 2;
  }

  /** Lässt das Modell von der Mitte aus wachsen. */
  grow(): void {
    if (this.#growth > 0 || this.#growing) return;
    this.#growing = true;
    if (!this.#motion) this.#growth = 1;
    this.#request();
  }

  showYear(year: number): void {
    this.#year = year;
    this.#show(this.#options.histories.map((history) => anomalyIn(history, year)));
  }

  /** Zeigt die Erwärmung des jüngsten Jahrzehnts. */
  showWarming(): void {
    this.#year = null;
    this.#show(this.#stations.map(({ warming }) => warming));
  }

  /** Markiert eine Station; mit `approach` fährt die Kamera an sie heran. */
  focus(station: Station, approach: boolean): void {
    this.#focus = station;
    this.#zoom = approach ? 1 : 0;
    this.#hover(-1);
    this.#request();
  }

  overview(): void {
    this.#zoom = 0;
    this.#request();
  }

  #createRenderer(): Renderer {
    const { cells } = this.#field;
    const farthest = Math.max(...cells.map(({ x, z }) => Math.hypot(x, z)));
    return new Renderer(
      this.#gl,
      cells.map(({ x, z }) => ({ x, z, delay: Math.hypot(x, z) / farthest })),
      { radius: this.#radius, colors: STRIPE_COLORS, scale: STRIPE_SCALE },
    );
  }

  #show(values: readonly (number | null)[]): void {
    this.#targets = this.#field.interpolate(values);
    this.#anomalies = values;
    this.#describeHovered();
    // Vor dem ersten Bild gibt es keinen Ausgangspunkt für eine Bewegung
    if (!this.#motion || this.#growth === 0) {
      this.#values.set(this.#targets);
      this.#velocities.fill(0);
    }
    this.#request();
  }

  #resize(): void {
    const { clientWidth, clientHeight } = this.#canvas;
    if (clientWidth === 0 || clientHeight === 0) return;
    this.#canvas.width = Math.round(clientWidth * this.#pixelRatio);
    this.#canvas.height = Math.round(clientHeight * this.#pixelRatio);
    const top = columnHeight(2.4);
    const points = GERMANY_OUTLINE.flat().flatMap(([lon, lat]) => {
      const { x, z } = toGround({ lat, lon });
      return [[x, 0, z] as const, [x, top, z] as const];
    });
    const base = { azimuth: BASE_AZIMUTH, tilt: BASE_TILT };
    const aspect = clientWidth / clientHeight;
    this.#framings = {
      today: frame(base, points, aspect, REGION),
      year: frame(base, points, aspect, REGION_BELOW_YEAR),
    };
    this.#view = this.#desiredView();
    this.#shift = this.#desiredShift();
    this.#draw();
  }

  get #framing(): Framing {
    return this.#framings[this.#year === null ? "today" : "year"];
  }

  /** Beim Heranfahren rückt die Station in die Bildmitte. */
  #desiredShift(): [number, number] {
    return this.#zoom > 0 ? [0, 0] : this.#framing.shift;
  }

  #desiredView(): View {
    const focus = this.#zoom > 0 && this.#focus ? toGround(this.#focus) : { x: 0, z: 0 };
    return {
      azimuth: BASE_AZIMUTH + this.#userAzimuth + this.#pointer.x * PARALLAX_AZIMUTH,
      tilt: BASE_TILT - this.#pointer.y * PARALLAX_TILT,
      distance: this.#framing.distance * (this.#zoom > 0 ? FOCUS_DISTANCE : 1),
      target: focus,
    };
  }

  #request(): void {
    if (this.#frame !== 0 || !this.#visible || this.#gl.isContextLost()) return;
    this.#lastFrame = 0;
    this.#frame = requestAnimationFrame(this.#tick);
  }

  readonly #tick = (now: number): void => {
    const elapsed = this.#lastFrame === 0 ? 1 / 60 : (now - this.#lastFrame) / 1000;
    this.#lastFrame = now;
    this.#adaptResolution(elapsed);
    const step = Math.min(elapsed, MAX_STEP_SECONDS);
    const moving = [this.#moveColumns(step), this.#moveLights(step), this.#moveCamera(step)];
    if (this.#growing && this.#growth < 1) {
      this.#growth = Math.min(1, this.#growth + step / GROWTH_SECONDS);
      moving.push(true);
    }
    this.#draw();
    this.#frame = this.#visible && moving.includes(true) ? requestAnimationFrame(this.#tick) : 0;
  };

  /** Senkt die Auflösung, wenn das Gerät mit dem Zeichnen nicht nachkommt. */
  #adaptResolution(elapsed: number): void {
    this.#slowFrames = elapsed > SLOW_FRAME_SECONDS ? this.#slowFrames + 1 : 0;
    if (this.#slowFrames < SLOW_FRAMES || this.#pixelRatio <= 1) return;
    this.#pixelRatio = Math.max(1, this.#pixelRatio * 0.75);
    this.#slowFrames = 0;
    this.#resize();
  }

  #moveColumns(step: number): boolean {
    let moving = false;
    for (let index = 0; index < this.#values.length; index++) {
      const value = this.#values[index] ?? 0;
      const distance = value - (this.#targets[index] ?? 0);
      const speed = this.#velocities[index] ?? 0;
      if (Math.abs(distance) < AT_REST && Math.abs(speed) < AT_REST) continue;
      const next = speed + (-2 * SPRING * speed - SPRING * SPRING * distance) * step;
      this.#velocities[index] = next;
      this.#values[index] = value + next * step;
      moving = true;
    }
    return moving;
  }

  #moveLights(step: number): boolean {
    let moving = false;
    this.#lightGround.forEach(({ x, z }, index) => {
      const offset = index * 4;
      const target = typeof this.#anomalies[index] === "number" ? 0.85 : 0;
      const current = this.#lights[offset + 3] ?? 0;
      const rate = this.#motion ? Math.min(1, step * LIGHT_RATE) : 1;
      const next = Math.abs(target - current) < 0.01 ? target : current + (target - current) * rate;
      moving ||= next !== target;
      const cell = this.#field.stationCells[index] ?? 0;
      this.#lights[offset] = x;
      this.#lights[offset + 1] = columnHeight(this.#values[cell] ?? 0) + 2;
      this.#lights[offset + 2] = z;
      this.#lights[offset + 3] = next;
    });
    return moving;
  }

  #moveCamera(step: number): boolean {
    const desired = this.#desiredView();
    const rate = this.#motion ? 1 - Math.exp(-step * CAMERA_RATE) : 1;
    let moving = false;
    const approach = (from: number, to: number, tolerance: number) => {
      if (Math.abs(to - from) < tolerance) return to;
      moving ||= rate < 1;
      return from + (to - from) * rate;
    };
    const { azimuth, tilt, distance, target } = this.#view;
    this.#view = {
      azimuth: approach(azimuth, desired.azimuth, 1e-4),
      tilt: approach(tilt, desired.tilt, 1e-4),
      distance: approach(distance, desired.distance, 0.2),
      target: {
        x: approach(target.x, desired.target.x, 0.1),
        z: approach(target.z, desired.target.z, 0.1),
      },
    };
    const [x, y] = this.#desiredShift();
    this.#shift = [approach(this.#shift[0], x, 5e-4), approach(this.#shift[1], y, 5e-4)];
    return moving;
  }

  #draw(): void {
    const { clientWidth, clientHeight, width, height } = this.#canvas;
    if (clientHeight === 0) return;
    this.#matrix = viewProjection(this.#view, clientWidth / clientHeight, this.#shift);

    this.#field.cells.forEach(({ neighbours }, index) => {
      const value = this.#values[index] ?? 0;
      let sum = 0;
      for (const neighbour of neighbours) sum += this.#values[neighbour] ?? 0;
      this.#columns[index * 2] = value;
      this.#columns[index * 2 + 1] = neighbours.length > 0 ? sum / neighbours.length : value;
    });
    this.#renderer.draw({
      matrix: this.#matrix,
      width,
      height,
      growth: this.#growth,
      highlight: this.#hovered,
      columns: this.#columns,
      // Stationen leuchten erst auf, wenn das Modell steht
      lights: this.#growth < 1 ? new Float32Array(4) : this.#lights,
    });
    this.#placeOverlays();
  }

  #toPixels(x: number, y: number, z: number): { x: number; y: number; depth: number } {
    const point = project(this.#matrix, x, y, z);
    return {
      x: ((point.x + 1) / 2) * this.#canvas.clientWidth,
      y: ((1 - point.y) / 2) * this.#canvas.clientHeight,
      depth: point.depth,
    };
  }

  #placeOverlays(): void {
    const { pin, tooltip } = this.#options;
    const place = (element: HTMLElement, position: Position, anomaly: number) => {
      const { x, z } = toGround(position);
      const point = this.#toPixels(x, columnHeight(anomaly), z);
      element.style.translate = `${point.x.toFixed(1)}px ${point.y.toFixed(1)}px`;
    };
    pin.hidden = !this.#focus || this.#growth < 1;
    if (this.#focus) {
      const cell = this.#field.stationCells[this.#stations.indexOf(this.#focus)];
      place(pin, this.#focus, this.#values[cell ?? -1] ?? 0);
    }
    const hovered = this.#field.cells[this.#hovered];
    tooltip.hidden = !hovered;
    if (hovered) place(tooltip, toPosition(hovered), this.#values[this.#hovered] ?? 0);
  }

  /** Vorderste Säule unter dem Zeiger oder −1. */
  #pick(clientX: number, clientY: number): number {
    const { left, top } = this.#canvas.getBoundingClientRect();
    const [x, y] = [clientX - left, clientY - top];
    const origin = this.#toPixels(0, 0, 0);
    const reach = Math.abs(this.#toPixels(this.#pitch, 0, 0).x - origin.x) * 0.6;
    let nearest = -1;
    let depth = Infinity;
    this.#field.cells.forEach((cell, index) => {
      const head = this.#toPixels(cell.x, columnHeight(this.#values[index] ?? 0), cell.z);
      if (Math.abs(head.x - x) > reach || y < head.y - reach || head.depth >= depth) return;
      if (y > this.#toPixels(cell.x, 0, cell.z).y + reach) return;
      nearest = index;
      depth = head.depth;
    });
    return nearest;
  }

  /** Nächste Station, die im gezeigten Zeitraum gemessen hat. */
  #stationAt(index: number): Station | null {
    const cell = this.#field.cells[index];
    if (!cell) return null;
    const measuring = this.#stations.filter((_, station) => this.#anomalies[station] !== null);
    return nearestStation(measuring, toPosition(cell))?.station ?? null;
  }

  #hover(index: number): void {
    if (index === this.#hovered) return;
    this.#hovered = index;
    this.#canvas.classList.toggle("is-over-model", index >= 0);
    this.#describeHovered();
    this.#request();
  }

  #describeHovered(): void {
    const station = this.#stationAt(this.#hovered);
    if (!station) return;
    const anomaly = this.#anomalies[this.#stations.indexOf(station)] ?? 0;
    this.#options.tooltip.textContent = this.#options.describe(station, this.#year, anomaly);
  }

  #listen(): void {
    const canvas = this.#canvas;
    let drag: { x: number; azimuth: number; active: boolean } | null = null;
    this.#options.surroundings.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse" || !this.#motion) return;
      const { left, top, width, height } = canvas.getBoundingClientRect();
      const relative = (value: number) => Math.max(-1, Math.min(1, value * 2 - 1));
      this.#pointer = {
        x: relative((event.clientX - left) / width),
        y: relative((event.clientY - top) / height),
      };
      this.#request();
    });
    canvas.addEventListener("pointerdown", (event) => {
      drag = { x: event.clientX, azimuth: this.#userAzimuth, active: false };
    });
    canvas.addEventListener("pointermove", (event) => {
      if (drag && event.buttons > 0) {
        const distance = event.clientX - drag.x;
        if (!drag.active && Math.abs(distance) > DRAG_THRESHOLD_PX) {
          drag.active = true;
          canvas.setPointerCapture(event.pointerId);
          this.#hover(-1);
        }
        if (drag.active) {
          this.#userAzimuth = drag.azimuth - distance * RADIANS_PER_PIXEL;
          this.#request();
        }
        return;
      }
      if (event.pointerType === "mouse") this.#hover(this.#pick(event.clientX, event.clientY));
    });
    canvas.addEventListener("pointerleave", () => {
      this.#hover(-1);
    });
    canvas.addEventListener("click", (event) => {
      const dragged = drag?.active ?? false;
      drag = null;
      if (dragged) return;
      const station = this.#stationAt(this.#pick(event.clientX, event.clientY));
      if (station) this.#options.onSelect(station);
    });
  }
}
