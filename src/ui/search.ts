import { stationLabel, type Station } from "../domain/catalog.ts";
import type { Position } from "../domain/geo.ts";
import { requireElement } from "./dom.ts";

export interface SearchHandlers {
  onQuery: (query: string) => Promise<void>;
  onPosition: (position: Position) => void;
}

function option(station: Station): HTMLOptionElement {
  const element = document.createElement("option");
  element.value = stationLabel(station);
  element.label = station.state;
  return element;
}

const LOCATION_OPTIONS: PositionOptions = { timeout: 10_000, maximumAge: 600_000 };

/** Eine Suche für Ort, Adresse, Postleitzahl und Station sowie der eigene Standort. */
export class Search {
  readonly #form = requireElement("search", HTMLFormElement);
  readonly #input = requireElement("search-query", HTMLInputElement);
  readonly #options = requireElement("search-options", HTMLDataListElement);
  readonly #locate = requireElement("locate", HTMLButtonElement);
  readonly #message = requireElement("search-message", HTMLParagraphElement);

  constructor({ onQuery, onPosition }: SearchHandlers) {
    const search = async (query: string) => {
      this.#setBusy(true);
      this.setMessage("Wird gesucht …");
      await onQuery(query);
      this.#setBusy(false);
    };
    this.#form.addEventListener("submit", (event) => {
      event.preventDefault();
      void search(this.#input.value);
    });
    for (const example of document.querySelectorAll<HTMLButtonElement>("[data-example]")) {
      example.addEventListener("click", () => {
        this.#input.value = example.textContent.trim();
        void search(this.#input.value);
      });
    }

    // Browser geben den Standort nur über HTTPS oder localhost frei
    this.#locate.hidden = !isSecureContext;
    this.#locate.addEventListener("click", () => {
      this.#setBusy(true);
      this.setMessage("Standort wird bestimmt …");
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          this.#setBusy(false);
          onPosition({ lat: coords.latitude, lon: coords.longitude });
        },
        ({ code }) => {
          this.#setBusy(false);
          this.setMessage(
            code === GeolocationPositionError.PERMISSION_DENIED
              ? "Der Standort ist nicht freigegeben. Geben Sie stattdessen einen Ort ein."
              : "Der Standort ließ sich nicht bestimmen. Geben Sie stattdessen einen Ort ein.",
          );
        },
        LOCATION_OPTIONS,
      );
    });
  }

  setStations(stations: readonly Station[]): void {
    // Über tausend Vorschläge entstehen erst, wenn jemand sucht
    this.#input.addEventListener(
      "focus",
      () => {
        this.#options.replaceChildren(...stations.filter(({ file }) => file !== null).map(option));
      },
      { once: true },
    );
    this.#setBusy(false);
  }

  setMessage(message: string): void {
    this.#message.textContent = message;
  }

  #setBusy(busy: boolean): void {
    this.#form.setAttribute("aria-busy", String(busy));
    for (const button of this.#form.querySelectorAll("button")) button.disabled = busy;
  }
}
