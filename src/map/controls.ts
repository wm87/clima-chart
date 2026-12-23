import L from "leaflet";
import { GERMANY } from "../config.ts";
import { HOME_ICON } from "./icons.ts";

export class HomeControl extends L.Control {
  override onAdd(map: L.Map): HTMLElement {
    const button = L.DomUtil.create("button", "leaflet-bar leaflet-control-home");
    button.type = "button";
    button.title = "Standardansicht (Deutschland)";
    button.setAttribute("aria-label", button.title);
    button.innerHTML = HOME_ICON;
    L.DomEvent.disableClickPropagation(button);
    button.addEventListener("click", () => map.fitBounds(GERMANY));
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
