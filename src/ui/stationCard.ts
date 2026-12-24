import { warmingRank, type Station } from "../domain/catalog.ts";
import {
  extremes,
  stationWarming,
  stripeValues,
  type Measure,
  type Period,
} from "../domain/insights.ts";
import type { YearRecord } from "../domain/series.ts";
import { requireElement } from "./dom.ts";
import {
  continueComparison,
  describeDifference,
  formatCount,
  formatElevation,
  formatPeriod,
  formatPrecipitation,
  formatTemperature,
} from "./format.ts";
import { Stripes } from "./stripes.ts";

const RECORDS: [label: string, measure: Measure, end: "min" | "max"][] = [
  ["Wärmstes Jahr", "temperature", "max"],
  ["Kältestes Jahr", "temperature", "min"],
  ["Nassestes Jahr", "precipitation", "max"],
  ["Trockenstes Jahr", "precipitation", "min"],
];

/** Karte zur gewählten Station: Kernaussage, Klimastreifen und Rekordjahre. */
export class StationCard {
  readonly #element = requireElement("station-card", HTMLElement);
  readonly #context = requireElement("station-context", HTMLParagraphElement);
  readonly #name = requireElement("station-name", HTMLHeadingElement);
  readonly #meta = requireElement("station-meta", HTMLParagraphElement);
  readonly #difference = requireElement("station-difference", HTMLElement);
  readonly #insight = requireElement("station-insight", HTMLParagraphElement);
  readonly #rank = requireElement("station-rank", HTMLParagraphElement);
  readonly #figure = requireElement("station-stripes", HTMLElement);
  readonly #records = requireElement("station-records", HTMLDListElement);
  readonly #actions = requireElement("station-actions", HTMLDivElement);
  readonly #stripes = new Stripes(this.#figure);

  /**
   * Zeigt sofort, was der Katalog weiß; die Messwerte folgen mit `showSeries`.
   * `context` erklärt, warum gerade diese Station erscheint.
   */
  showStation(
    station: Station,
    stations: readonly Station[],
    context = "Ausgewählte Station",
  ): void {
    this.#context.textContent = context;
    this.#name.textContent = station.name;
    this.#meta.textContent = [
      station.state,
      formatElevation(station),
      station.period ? `Messungen ${formatPeriod(station.period)}` : null,
    ]
      .filter(Boolean)
      .join(" · ");
    const place = warmingRank(stations, station);
    this.#rank.hidden = !place;
    if (place) {
      this.#rank.textContent = `Platz ${formatCount(place.rank)} von ${formatCount(place.total)} vergleichbaren Stationen, die stärkste Erwärmung zuerst.`;
    }
  }

  showSeries(station: Station, records: readonly YearRecord[], baseline: Period): void {
    const warming = stationWarming(records, baseline);
    this.#difference.textContent = warming ? describeDifference(warming.difference) : "";
    this.#difference.hidden = !warming;
    this.#insight.textContent = warming
      ? continueComparison(warming, baseline, "hier")
      : `Für einen Vergleich mit ${formatPeriod(baseline)} reichen die Temperaturwerte dieser Station nicht aus.`;

    const { stripes, usesBaseline } = stripeValues(records, baseline);
    if (extremes(records, "temperature")) {
      this.#stripes.render({
        subject: station.name,
        stripes,
        baseline: usesBaseline ? baseline : null,
      });
    } else {
      this.#figure.hidden = true;
    }
    this.#renderRecords(records);
    this.#actions.hidden = false;
  }

  showMessage(message: string): void {
    this.#difference.hidden = true;
    this.#insight.textContent = message;
    this.#figure.hidden = true;
    this.#records.replaceChildren();
    this.#actions.hidden = true;
  }

  /** Bringt die Karte ins Bild, falls sie auf kleinen Bildschirmen darunter liegt. */
  reveal(block: ScrollLogicalPosition = "nearest"): void {
    this.#element.scrollIntoView({ block });
  }

  #renderRecords(records: readonly YearRecord[]): void {
    this.#records.replaceChildren(
      ...RECORDS.flatMap(([label, measure, end]) => {
        const record = extremes(records, measure)?.[end];
        if (!record) return [];
        const format = measure === "temperature" ? formatTemperature : formatPrecipitation;
        const group = document.createElement("div");
        const term = document.createElement("dt");
        const year = document.createElement("dd");
        const value = document.createElement("dd");
        term.textContent = label;
        year.className = "record-year";
        year.textContent = String(record.year);
        value.className = "record-value";
        value.textContent = format(record.value);
        group.append(term, year, value);
        return [group];
      }),
    );
  }
}
