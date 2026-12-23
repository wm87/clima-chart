import { requireElement } from "./dom.ts";
import { formatCount } from "./format.ts";

export interface StationCounts {
  total: number;
  withData: number;
  visible: number;
}

/** Filter nach Datenlage samt Anzahl der sichtbaren Stationen. */
export class StationFilter {
  readonly #container = requireElement("station-filter", HTMLDivElement);
  readonly #count = requireElement("station-count", HTMLSpanElement);

  constructor(onChange: (onlyWithData: boolean) => void) {
    const checkbox = requireElement("only-with-data", HTMLInputElement);
    checkbox.addEventListener("change", () => {
      onChange(checkbox.checked);
    });
  }

  setCounts({ total, withData, visible }: StationCounts): void {
    this.#count.textContent = `${formatCount(visible)} sichtbar · ${formatCount(withData)} von ${formatCount(total)} mit Messdaten`;
    this.#container.hidden = false;
  }
}
