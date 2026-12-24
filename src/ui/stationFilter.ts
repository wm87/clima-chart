import type { Station } from "../domain/catalog.ts";
import { requireElement } from "./dom.ts";
import { formatCount, formatTemperature } from "./format.ts";
import { stripeColor } from "./stripes.ts";

export interface StationCounts {
  total: number;
  withData: number;
}

const LEGEND_STEPS = 5;

/** Legende der Karte; blendet auf Wunsch auch Stationen ohne Messdaten ein. */
export class StationFilter {
  readonly #count = requireElement("station-count", HTMLElement);

  constructor(onChange: (includeMissing: boolean) => void) {
    const checkbox = requireElement("include-missing", HTMLInputElement);
    const legend = requireElement("legend-missing", HTMLLIElement);
    checkbox.addEventListener("change", () => {
      legend.hidden = !checkbox.checked;
      onChange(checkbox.checked);
    });
  }

  /** Zeigt die Farben, die auf der Karte vorkommen, von der schwächsten zur stärksten Erwärmung. */
  setScale(stations: readonly Station[]): void {
    const values = stations.flatMap(({ warming }) => (warming === null ? [] : [warming]));
    if (values.length === 0) return;
    const [weakest, strongest] = [Math.min(...values), Math.max(...values)];
    requireElement("legend-scale", HTMLElement).replaceChildren(
      ...Array.from({ length: LEGEND_STEPS }, (_, step) => {
        const swatch = document.createElement("span");
        const share = step / (LEGEND_STEPS - 1);
        swatch.style.backgroundColor = stripeColor(weakest + (strongest - weakest) * share);
        return swatch;
      }),
    );
    requireElement("legend-range", HTMLElement).textContent =
      `${formatTemperature(weakest)} bis ${formatTemperature(strongest)} wärmer`;
  }

  setCounts({ total, withData }: StationCounts): void {
    this.#count.textContent = `${formatCount(withData)} von ${formatCount(total)} Stationen haben Messdaten.`;
  }
}
