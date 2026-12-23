import { requireElement } from "./dom.ts";
import { formatCount } from "./format.ts";

export interface StationCounts {
  total: number;
  withData: number;
}

/** Blendet auf Wunsch auch Stationen ohne Messdaten ein. */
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

  setCounts({ total, withData }: StationCounts): void {
    this.#count.textContent = `${formatCount(withData)} von ${formatCount(total)} Stationen haben Messdaten.`;
  }
}
