import { findStation, stationLabel, type Station } from "../domain/catalog.ts";
import { requireElement } from "./dom.ts";

/** Direkte Stationsauswahl; macht jede Station ohne Kartenbedienung erreichbar. */
export class StationSearch {
  readonly #form = requireElement("station-search", HTMLFormElement);
  readonly #input = requireElement("station-query", HTMLInputElement);
  readonly #options = requireElement("station-options", HTMLDataListElement);
  #stations: readonly Station[] = [];

  constructor(onSelect: (station: Station) => void) {
    this.#input.addEventListener("input", () => {
      this.#input.setCustomValidity("");
    });
    this.#form.addEventListener("submit", (event) => {
      event.preventDefault();
      const station = findStation(this.#stations, this.#input.value);
      if (station) {
        this.#input.value = stationLabel(station);
        onSelect(station);
      } else {
        this.#input.setCustomValidity("Keine Station mit diesem Namen oder dieser ID gefunden.");
        this.#input.reportValidity();
      }
    });
  }

  setStations(stations: readonly Station[]): void {
    this.#stations = stations;
    this.#options.replaceChildren(
      ...stations.map((station) => {
        const option = document.createElement("option");
        option.value = stationLabel(station);
        option.label = station.state;
        return option;
      }),
    );
    this.#form.hidden = false;
  }
}
