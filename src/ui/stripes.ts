import type { Period, StripeValue } from "../domain/insights.ts";
import { describeDifference, formatPeriod } from "./format.ts";

const SVG = "http://www.w3.org/2000/svg";
/** Ab dieser Abweichung ist die Farbe voll gesättigt; für alle Orte gleich, damit sie vergleichbar sind. */
export const STRIPE_SCALE = 2.6;
/** Von kalt nach warm mit neutraler Mitte, nach den Klimastreifen von Ed Hawkins. */
export const STRIPE_COLORS = [
  "#08306b",
  "#08519c",
  "#2171b5",
  "#4292c6",
  "#6baed6",
  "#9ecae1",
  "#c6dbef",
  "#e9eef2",
  "#fdd7c8",
  "#fcbba1",
  "#fc9272",
  "#fb6a4a",
  "#ef3b2c",
  "#cb181d",
  "#67000d",
] as const;
const MISSING_COLOR = "#33434f";
const HINT = "Ein Streifen je Jahr: Blau war kälter, Rot wärmer";

export function stripeColor(anomaly: number | null): string {
  if (anomaly === null) return MISSING_COLOR;
  const position = (Math.max(-1, Math.min(1, anomaly / STRIPE_SCALE)) + 1) / 2;
  return STRIPE_COLORS[Math.round(position * (STRIPE_COLORS.length - 1))] ?? MISSING_COLOR;
}

export interface StripeContent {
  /** Wofür die Streifen stehen, zum Beispiel „Deutschland“. */
  subject: string;
  stripes: readonly StripeValue[];
  /** Referenzperiode oder `null`, wenn mit dem Mittel der ganzen Messreihe verglichen wird. */
  baseline: Period | null;
}

export interface StripeOptions {
  /** Erklärung unter den Streifen, solange kein Jahr gewählt ist. */
  hint?: string;
  /** Beschreibt das gewählte Jahr unter den Streifen, sofern es nicht schon anderswo steht. */
  showReadout?: boolean;
  /** Zugängliche Aufforderung hinter dem Namen, zum Beispiel „Jahr auswählen“. */
  action?: string;
  /** Der Zeiger liegt über einem Jahr oder hat die Streifen verlassen. */
  onPreview?: (year: number | null) => void;
  /** Ein Jahr wurde mit Klick, Finger oder Taste gewählt. */
  onPick?: (year: number) => void;
}

/** Klimastreifen: ein Streifen je Jahr, mit Maus, Finger und Pfeiltasten ablesbar. */
export class Stripes {
  readonly #figure: HTMLElement;
  readonly #options: StripeOptions;
  readonly #plot = document.createElement("div");
  readonly #svg = document.createElementNS(SVG, "svg");
  readonly #veil = document.createElement("span");
  readonly #marker = document.createElement("span");
  readonly #first = document.createElement("span");
  readonly #last = document.createElement("span");
  readonly #readout = document.createElement("span");
  #content: StripeContent | null = null;
  #index = 0;

  constructor(figure: HTMLElement, options: StripeOptions = {}) {
    this.#figure = figure;
    this.#options = options;
    this.#plot.className = "stripes-plot";
    this.#plot.tabIndex = 0;
    this.#plot.setAttribute("role", "slider");
    this.#svg.setAttribute("preserveAspectRatio", "none");
    this.#svg.setAttribute("aria-hidden", "true");
    this.#veil.className = "stripes-veil";
    this.#marker.className = "stripes-marker";
    this.#plot.append(this.#svg, this.#veil, this.#marker);

    const axis = document.createElement("figcaption");
    axis.className = "stripes-axis";
    this.#readout.className = "stripes-readout";
    axis.append(this.#first, this.#readout, this.#last);
    figure.replaceChildren(this.#plot, axis);
    this.#listen();
  }

  render(content: StripeContent): void {
    this.#content = content;
    const { stripes, subject } = content;
    this.#svg.setAttribute("viewBox", `0 0 ${stripes.length} 1`);
    this.#svg.replaceChildren(
      ...stripes.map(({ anomaly }, x) => {
        const rect = document.createElementNS(SVG, "rect");
        rect.setAttribute("x", String(x));
        // Etwas breiter als ein Jahr, sonst blitzen zwischen den Streifen helle Linien auf
        rect.setAttribute("width", "1.05");
        rect.setAttribute("height", "1");
        rect.setAttribute("fill", stripeColor(anomaly));
        return rect;
      }),
    );
    this.#index = stripes.length - 1;
    this.#first.textContent = String(stripes[0]?.year ?? "");
    this.#last.textContent = String(stripes.at(-1)?.year ?? "");
    const action = this.#options.action ?? "Jahr auswählen";
    this.#plot.setAttribute("aria-label", `Klimastreifen ${subject}, ${action}`);
    this.#plot.setAttribute("aria-valuemin", String(stripes[0]?.year ?? 0));
    this.#plot.setAttribute("aria-valuemax", String(stripes.at(-1)?.year ?? 0));
    this.#figure.hidden = false;
    this.#updateValue();
    this.clear();
    this.dim(null);
  }

  /** Zeigt ein Jahr an, ohne `onPreview` oder `onPick` auszulösen. */
  show(year: number): void {
    this.#show(this.#indexOf(year));
  }

  /** Entfernt die Markierung und zeigt wieder die Erklärung. */
  clear(): void {
    this.#marker.hidden = true;
    this.#readout.textContent = this.#options.hint ?? HINT;
  }

  /** Dunkelt einen Zeitraum ab, zum Beispiel die Jahre nach dem gezeigten. */
  dim(period: Period | null): void {
    const count = this.#content?.stripes.length ?? 0;
    this.#veil.hidden = !period || period[0] > period[1];
    if (!period || count === 0) return;
    const start = this.#indexOf(period[0]);
    const end = this.#indexOf(period[1]) + 1;
    this.#veil.style.left = `${(start / count) * 100}%`;
    this.#veil.style.right = `${(1 - end / count) * 100}%`;
  }

  #listen(): void {
    const at = (event: PointerEvent) => {
      const { left, width } = this.#plot.getBoundingClientRect();
      const count = this.#content?.stripes.length ?? 0;
      return Math.floor(((event.clientX - left) / width) * count);
    };
    this.#plot.addEventListener("pointermove", (event) => {
      if (event.buttons > 0) this.#pick(at(event));
      else this.#preview(at(event));
    });
    this.#plot.addEventListener("pointerdown", (event) => {
      this.#pick(at(event));
    });
    this.#plot.addEventListener("pointerleave", () => {
      if (this.#options.onPreview) this.#options.onPreview(null);
      else if (document.activeElement !== this.#plot) this.clear();
    });
    this.#plot.addEventListener("focus", () => {
      if (!this.#options.onPick && this.#plot.matches(":focus-visible")) this.#show(this.#index);
    });
    this.#plot.addEventListener("blur", () => {
      if (!this.#options.onPick) this.clear();
    });
    this.#plot.addEventListener("keydown", (event) => {
      const last = (this.#content?.stripes.length ?? 1) - 1;
      const target = {
        ArrowLeft: this.#index - 1,
        ArrowDown: this.#index - 1,
        ArrowRight: this.#index + 1,
        ArrowUp: this.#index + 1,
        PageDown: this.#index - 10,
        PageUp: this.#index + 10,
        Home: 0,
        End: last,
      }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      this.#pick(target);
    });
  }

  #indexOf(year: number): number {
    const index = this.#content?.stripes.findLastIndex((stripe) => stripe.year <= year) ?? 0;
    return Math.max(0, index);
  }

  #preview(index: number): void {
    const year = this.#show(index);
    if (year !== null) this.#options.onPreview?.(year);
  }

  #pick(index: number): void {
    const year = this.#show(index);
    if (year !== null) this.#options.onPick?.(year);
  }

  #show(index: number): number | null {
    const { stripes = [] } = this.#content ?? {};
    if (stripes.length === 0) return null;
    this.#index = Math.max(0, Math.min(stripes.length - 1, index));
    this.#updateValue();
    if (this.#options.showReadout ?? true) this.#readout.textContent = this.#describe();
    this.#marker.style.left = `${((this.#index + 0.5) / stripes.length) * 100}%`;
    this.#marker.hidden = false;
    return stripes[this.#index]?.year ?? null;
  }

  #describe(): string {
    const value = this.#content?.stripes[this.#index];
    if (!this.#content || !value) return "";
    if (value.anomaly === null) return `${value.year}: kein Messwert`;
    const difference = describeDifference(value.anomaly);
    const relation = difference === "genauso warm" ? "wie" : "als";
    const reference = this.#content.baseline
      ? `${relation} ${formatPeriod(this.#content.baseline)}`
      : `${relation} im Mittel dieser Station`;
    return `${value.year}: ${difference} ${reference}`;
  }

  #updateValue(): void {
    this.#plot.setAttribute(
      "aria-valuenow",
      String(this.#content?.stripes[this.#index]?.year ?? 0),
    );
    this.#plot.setAttribute("aria-valuetext", this.#describe());
  }
}
