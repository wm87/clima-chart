import type { Matrix } from "./camera.ts";

type Color = readonly [red: number, green: number, blue: number];

export interface Column {
  x: number;
  z: number;
  /** Entfernung von der Modellmitte von 0 bis 1; steuert, wann die Säule beim Start wächst. */
  delay: number;
}

export interface Frame {
  matrix: Matrix;
  /** Auflösung in Gerätepixeln. */
  width: number;
  height: number;
  /** 0 = noch nicht gewachsen, 1 = vollständig. */
  growth: number;
  /** Säule unter dem Zeiger oder −1. */
  highlight: number;
  /** Je Säule Abweichung und Mittel der Nachbarn in °C. */
  columns: Float32Array;
  /** Je Lichtpunkt x, y, z und Deckkraft. */
  lights: Float32Array;
}

/** Höhe einer Säule in Kilometern der Modellfläche. Gleiche Formel wie im Shader. */
const BASE_HEIGHT = 74;
const HEIGHT_PER_DEGREE = 26;
const MIN_HEIGHT = 6;

export function columnHeight(anomaly: number): number {
  return Math.max(MIN_HEIGHT, BASE_HEIGHT + anomaly * HEIGHT_PER_DEGREE);
}

const COLUMN_VERTEX = `#version 300 es
precision highp float;
uniform mat4 u_matrix;
uniform vec3 u_colors[COLOR_COUNT];
uniform float u_scale;
uniform float u_growth;
uniform float u_radius;
uniform int u_highlight;
layout(location = 0) in vec3 a_corner;
layout(location = 1) in vec3 a_normal;
layout(location = 2) in vec3 a_cell;
layout(location = 3) in vec2 a_anomaly;
out vec3 v_color;
out vec3 v_light;
out float v_drop;

float heightOf(float anomaly) {
  return max(${MIN_HEIGHT.toFixed(1)}, ${BASE_HEIGHT.toFixed(1)} + anomaly * ${HEIGHT_PER_DEGREE.toFixed(1)});
}

void main() {
  float grown = smoothstep(0.0, 1.0, clamp(u_growth * 1.7 - a_cell.z * 0.7, 0.0, 1.0));
  float height = heightOf(a_anomaly.x) * grown;
  float around = heightOf(a_anomaly.y) * grown;
  vec3 position = vec3(a_cell.x, a_corner.y * height, a_cell.y);
  position.xz += a_corner.xz * u_radius * grown;
  gl_Position = u_matrix * vec4(position, 1.0);

  float place = (clamp(a_anomaly.x / u_scale, -1.0, 1.0) + 1.0) * 0.5 * float(COLOR_COUNT - 1);
  int index = min(int(place), COLOR_COUNT - 2);
  v_color = mix(u_colors[index], u_colors[index + 1], place - float(index));

  // Hauptlicht von links oben, dazu schwaches Himmelslicht
  float sun = max(dot(a_normal, normalize(vec3(-0.55, 0.78, 0.3))), 0.0);
  float sky = 0.5 + 0.5 * a_normal.y;
  // Säulen zwischen höheren Nachbarn liegen im Schatten, herausragende fangen Licht
  float relief = clamp((height - around) / 22.0, -1.0, 1.0);
  float shade = 0.24 * sky + 0.98 * sun;
  shade *= 1.0 + (relief < 0.0 ? 0.42 : 0.22) * relief;
  v_light = vec3(shade) + (gl_InstanceID == u_highlight ? 0.55 : 0.0);
  v_drop = (1.0 - a_corner.y) * height;
}`;

const COLUMN_FRAGMENT = `#version 300 es
precision highp float;
in vec3 v_color;
in vec3 v_light;
in float v_drop;
out vec4 color;

void main() {
  // Nach unten lösen sich die Säulen im Hintergrund der Seite auf
  float opacity = 1.0 - smoothstep(4.0, 96.0, v_drop);
  color = vec4(pow(v_color * v_light, vec3(1.0 / 2.2)) * opacity, opacity);
}`;

const LIGHT_VERTEX = `#version 300 es
precision highp float;
uniform mat4 u_matrix;
uniform float u_size;
layout(location = 0) in vec4 a_light;
out float v_alpha;

void main() {
  gl_Position = u_matrix * vec4(a_light.xyz, 1.0);
  gl_PointSize = u_size;
  v_alpha = a_light.w;
}`;

const LIGHT_FRAGMENT = `#version 300 es
precision highp float;
in float v_alpha;
out vec4 color;

void main() {
  // Dunkler Rand, damit die Punkte auch auf hellen Säulen zu sehen sind
  float distance = length(gl_PointCoord - 0.5) * 2.0;
  float alpha = v_alpha * (1.0 - smoothstep(0.75, 1.0, distance));
  float core = 1.0 - smoothstep(0.35, 0.6, distance);
  color = vec4(vec3(core * alpha), alpha);
}`;

/** Wandelt eine Farbe wie `#137b72` in lineares Licht um, damit die Beleuchtung stimmt. */
function toLinear(hex: string): Color {
  const channel = (start: number) => (parseInt(hex.slice(start, start + 2), 16) / 255) ** 2.2;
  return [channel(1), channel(3), channel(5)];
}

/** Sechseckige Säule mit Radius und Höhe 1: Deckfläche und sechs Seiten. */
function columnGeometry(): Float32Array {
  const corner = (index: number) => {
    const angle = ((index + 0.5) * Math.PI) / 3;
    return [Math.cos(angle), Math.sin(angle)] as const;
  };
  const vertices: number[] = [];
  for (let side = 0; side < 6; side++) {
    const [ax, az] = corner(side);
    const [bx, bz] = corner(side + 1);
    const normal = [(ax + bx) / Math.sqrt(3), 0, (az + bz) / Math.sqrt(3)];
    const up = [0, 1, 0];
    vertices.push(0, 1, 0, ...up, bx, 1, bz, ...up, ax, 1, az, ...up);
    vertices.push(ax, 1, az, ...normal, bx, 1, bz, ...normal, ax, 0, az, ...normal);
    vertices.push(bx, 1, bz, ...normal, bx, 0, bz, ...normal, ax, 0, az, ...normal);
  }
  return new Float32Array(vertices);
}

function createProgram(gl: WebGL2RenderingContext, vertex: string, fragment: string): WebGLProgram {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) throw new Error("WebGL-Shader lässt sich nicht anlegen.");
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
    const logs = (gl.getAttachedShaders(program) ?? []).map((shader) =>
      gl.getShaderInfoLog(shader),
    );
    throw new Error(
      `WebGL-Shader fehlerhaft: ${[...logs, gl.getProgramInfoLog(program)].join(" ")}`,
    );
  }
  return program;
}

/** Zeichnet das Säulenmodell und die Lichtpunkte der Stationen mit WebGL 2. */
export class Renderer {
  readonly #gl: WebGL2RenderingContext;
  readonly #columns: WebGLProgram;
  readonly #columnArray: WebGLVertexArrayObject;
  readonly #anomalyBuffer: WebGLBuffer;
  readonly #lights: WebGLProgram;
  readonly #lightArray: WebGLVertexArrayObject;
  readonly #lightBuffer: WebGLBuffer;
  readonly #vertices: number;
  readonly #count: number;
  readonly #locations = new Map<string, WebGLUniformLocation | null>();

  constructor(
    gl: WebGL2RenderingContext,
    columns: readonly Column[],
    style: { radius: number; colors: readonly string[]; scale: number },
  ) {
    this.#gl = gl;
    this.#count = columns.length;
    this.#columns = createProgram(
      gl,
      COLUMN_VERTEX.replaceAll("COLOR_COUNT", String(style.colors.length)),
      COLUMN_FRAGMENT,
    );
    this.#lights = createProgram(gl, LIGHT_VERTEX, LIGHT_FRAGMENT);

    const geometry = columnGeometry();
    this.#vertices = geometry.length / 6;
    this.#columnArray = gl.createVertexArray();
    gl.bindVertexArray(this.#columnArray);
    this.#attribute(geometry, [3, 3], 0);
    this.#attribute(new Float32Array(columns.flatMap(({ x, z, delay }) => [x, z, delay])), [3], 2);
    this.#anomalyBuffer = this.#attribute(new Float32Array(columns.length * 2), [2], 3);
    for (const location of [2, 3]) gl.vertexAttribDivisor(location, 1);

    this.#lightArray = gl.createVertexArray();
    gl.bindVertexArray(this.#lightArray);
    this.#lightBuffer = this.#attribute(new Float32Array(4), [4], 0);
    gl.bindVertexArray(null);

    gl.useProgram(this.#columns);
    gl.uniform3fv(this.#uniform(this.#columns, "u_colors"), style.colors.flatMap(toLinear));
    gl.uniform1f(this.#uniform(this.#columns, "u_scale"), style.scale);
    gl.uniform1f(this.#uniform(this.#columns, "u_radius"), style.radius);
    gl.enable(gl.CULL_FACE);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
  }

  draw({ matrix, width, height, growth, highlight, columns, lights }: Frame): void {
    const gl = this.#gl;
    gl.viewport(0, 0, width, height);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.useProgram(this.#columns);
    gl.uniformMatrix4fv(this.#uniform(this.#columns, "u_matrix"), false, matrix);
    gl.uniform1f(this.#uniform(this.#columns, "u_growth"), growth);
    gl.uniform1i(this.#uniform(this.#columns, "u_highlight"), highlight);
    gl.bindVertexArray(this.#columnArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#anomalyBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, columns, gl.DYNAMIC_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, this.#vertices, this.#count);

    gl.enable(gl.BLEND);
    gl.useProgram(this.#lights);
    gl.uniformMatrix4fv(this.#uniform(this.#lights, "u_matrix"), false, matrix);
    gl.uniform1f(this.#uniform(this.#lights, "u_size"), Math.max(4, height / 150));
    gl.bindVertexArray(this.#lightArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#lightBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, lights, gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.POINTS, 0, lights.length / 4);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }

  #uniform(program: WebGLProgram, name: string): WebGLUniformLocation | null {
    // Namen, die beide Programme verwenden, unterscheidet die Kennung des Programms
    const key = `${program === this.#columns ? "columns" : "lights"}.${name}`;
    let location = this.#locations.get(key);
    if (location === undefined) {
      location = this.#gl.getUniformLocation(program, name);
      this.#locations.set(key, location);
    }
    return location;
  }

  /** Legt einen Puffer an und verteilt ihn der Reihe nach auf Attribute ab `location`. */
  #attribute(data: Float32Array, sizes: readonly number[], location: number): WebGLBuffer {
    const gl = this.#gl;
    const buffer = gl.createBuffer();
    const stride = sizes.reduce((sum, size) => sum + size, 0) * data.BYTES_PER_ELEMENT;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    let offset = 0;
    sizes.forEach((size, index) => {
      gl.enableVertexAttribArray(location + index);
      gl.vertexAttribPointer(location + index, size, gl.FLOAT, false, stride, offset);
      offset += size * data.BYTES_PER_ELEMENT;
    });
    return buffer;
  }
}
