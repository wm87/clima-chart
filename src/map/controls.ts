import L from "leaflet";
import { MAP_CENTER, MAP_ZOOM } from "../config.ts";
import { HOME_ICON } from "./icons.ts";

export class HomeControl extends L.Control {
  override onAdd(map: L.Map): HTMLElement {
    const button = L.DomUtil.create("button", "leaflet-bar leaflet-control-home");
    button.type = "button";
    button.title = "Standardansicht (Deutschland)";
    button.setAttribute("aria-label", button.title);
    button.innerHTML = HOME_ICON;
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
