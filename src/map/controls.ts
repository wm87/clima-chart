import L from "leaflet";
import { MAP_CENTER, MAP_ZOOM, NARROW_SCREEN } from "../config.ts";
import { formatCount } from "../ui/format.ts";

export class HomeControl extends L.Control {
  override onAdd(map: L.Map): HTMLElement {
    const button = L.DomUtil.create("button", "leaflet-bar leaflet-control-home");
    button.type = "button";
    button.title = "Standardansicht (Deutschland)";
    button.setAttribute("aria-label", button.title);
    button.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m3 10 9-7 9 7M5.5 9v11h13V9M9 20v-7h6v7" /></svg>';
    L.DomEvent.disableClickPropagation(button);
    button.addEventListener("click", () => map.setView(MAP_CENTER, MAP_ZOOM));
    return button;
  }
}

/** Zeigt die Koordinaten des Mauszeigers; für Bedienung und Screenreader nicht nötig. */
export class CoordinatesControl extends L.Control {
  override onAdd(map: L.Map): HTMLElement {
    const container = L.DomUtil.create("div", "leaflet-control-coordinates");
    container.setAttribute("aria-hidden", "true");
    container.hidden = true;
    map.on("mousemove", ({ latlng }: L.LeafletMouseEvent) => {
      const { lat, lng } = latlng.wrap();
      container.textContent = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      container.hidden = false;
    });
    map.on("mouseout", () => {
      container.hidden = true;
    });
    return container;
  }
}

export interface StationCounts {
  total: number;
  withData: number;
  visible: number;
}

export class FilterControl extends L.Control {
  readonly #container = L.DomUtil.create("div", "leaflet-bar leaflet-control dwd-filter-control");
  readonly #count = L.DomUtil.create("div", "dwd-filter-count");

  constructor(onChange: (onlyWithData: boolean) => void) {
    super({ position: "topright" });
    const label = L.DomUtil.create("label", "dwd-filter-label", this.#container);
    const checkbox = L.DomUtil.create("input", "", label);
    checkbox.type = "checkbox";
    label.append("Nur Stationen mit Messdaten");
    this.#container.append(this.#count);
    checkbox.addEventListener("change", () => {
      onChange(checkbox.checked);
    });
    L.DomEvent.disableClickPropagation(this.#container);
    L.DomEvent.disableScrollPropagation(this.#container);
  }

  override onAdd(): HTMLElement {
    return this.#container;
  }

  /** Auf schmalen Bildschirmen steht der Filter außerhalb, damit er keine Stationen verdeckt. */
  place(map: L.Map, outside: HTMLElement): void {
    const narrow = matchMedia(NARROW_SCREEN);
    const update = () => {
      if (narrow.matches) {
        this.remove();
        outside.append(this.#container);
      } else {
        this.addTo(map);
      }
    };
    update();
    narrow.addEventListener("change", update);
  }

  setCounts({ total, withData, visible }: StationCounts): void {
    this.#count.textContent = `${formatCount(visible)} sichtbar · ${formatCount(withData)} von ${formatCount(total)} mit Messdaten`;
  }
}

const LEGEND = [
  ["available", "Messdaten verfügbar"],
  ["missing", "Keine Messdaten"],
  ["selected", "Ausgewählte Station"],
] as const;

export class LegendControl extends L.Control {
  override onAdd(): HTMLElement {
    const container = L.DomUtil.create("div", "leaflet-bar leaflet-control dwd-legend-control");
    L.DomUtil.create("div", "dwd-legend-title", container).textContent = "Kartenlegende";
    for (const [state, label] of LEGEND) {
      const row = L.DomUtil.create("div", "dwd-legend-row", container);
      L.DomUtil.create("span", `dwd-legend-swatch dwd-legend-swatch--${state}`, row);
      row.append(label);
    }
    L.DomEvent.disableClickPropagation(container);
    return container;
  }
}
