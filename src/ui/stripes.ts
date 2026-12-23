import type { Period, StripeValue } from "../domain/insights.ts";
import { describeDifference, formatPeriod } from "./format.ts";

const SVG = "http://www.w3.org/2000/svg";
/** Ab dieser Abweichung ist die Farbe voll gesättigt; für alle Orte gleich, damit sie vergleichbar sind. */
const FULL_SCALE = 2.6;
/** Von kalt nach warm mit neutraler Mitte, nach den Klimastreifen von Ed Hawkins. */
const COLORS = [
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
const MISSING_COLOR = "#d5dce1";

export function stripeColor(anomaly: number | null): string {
  if (anomaly === null) return MISSING_COLOR;
  const position = (Math.max(-1, Math.min(1, anomaly / FULL_SCALE)) + 1) / 2;
  return COLORS[Math.round(position * (COLORS.length - 1))] ?? MISSING_COLOR;
}

export interface StripeContent {
  /** Wofür die Streifen stehen, zum Beispiel „Deutschland“. */
  subject: string;
  stripes: readonly StripeValue[];
  /** Referenzperiode oder `null`, wenn mit dem Mittel der ganzen Messreihe verglichen wird. */
  baseline: Period | null;
}

/** Klimastreifen: ein Streifen je Jahr, mit Maus, Finger und Pfeiltasten ablesbar. */
export class Stripes {
  readonly #figure: HTMLElement;
  readonly #plot = document.createElement("div");
  readonly #svg = document.createElementNS(SVG, "svg");
  readonly #marker = document.createElement("span");
  readonly #first = document.createElement("span");
  readonly #last = document.createElement("span");
  readonly #readout = document.createElement("span");
  #content: StripeContent | null = null;
  #index = 0;

  constructor(figure: HTMLElement) {
    this.#figure = figure;
    this.#plot.className = "stripes-plot";
    this.#plot.tabIndex = 0;
    this.#plot.setAttribute("role", "slider");
    this.#svg.setAttribute("preserveAspectRatio", "none");
    this.#svg.setAttribute("aria-hidden", "true");
    this.#marker.className = "stripes-marker";
    this.#plot.append(this.#svg, this.#marker);

    const axis = document.createElement("figcaption");
    axis.className = "stripes-axis";
    this.#readout.className = "stripes-readout";
    axis.append(this.#first, this.#readout, this.#last);
    figure.replaceChildren(this.#plot, axis);

    const pick = (event: PointerEvent) => {
      const { left, width } = this.#plot.getBoundingClientRect();
      const count = this.#content?.stripes.length ?? 0;
      this.#select(Math.floor(((event.clientX - left) / width) * count));
    };
    this.#plot.addEventListener("pointermove", pick);
    this.#plot.addEventListener("pointerdown", pick);
    this.#plot.addEventListener("pointerleave", () => {
      if (document.activeElement !== this.#plot) this.#reset();
    });
    this.#plot.addEventListener("focus", () => {
      if (this.#plot.matches(":focus-visible")) this.#select(this.#index);
    });
    this.#plot.addEventListener("blur", () => {
      this.#reset();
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
      this.#select(target);
    });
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
    this.#plot.setAttribute("aria-label", `Klimastreifen ${subject}, Jahr auswählen`);
    this.#plot.setAttribute("aria-valuemin", String(stripes[0]?.year ?? 0));
    this.#plot.setAttribute("aria-valuemax", String(stripes.at(-1)?.year ?? 0));
    this.#figure.hidden = false;
    this.#updateValue();
    this.#reset();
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

  #select(index: number): void {
    const count = this.#content?.stripes.length ?? 0;
    if (count === 0) return;
    this.#index = Math.max(0, Math.min(count - 1, index));
    this.#updateValue();
    this.#readout.textContent = this.#describe();
    this.#marker.style.left = `${((this.#index + 0.5) / count) * 100}%`;
    this.#marker.hidden = false;
  }

  #reset(): void {
    this.#marker.hidden = true;
    this.#readout.textContent = "Ein Streifen je Jahr: Blau war kälter, Rot wärmer";
  }
}
