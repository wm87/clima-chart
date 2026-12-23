import type { ClimateCharts } from "../chart/climateCharts.ts";
import type { Station } from "../domain/catalog.ts";
import type { Period } from "../domain/insights.ts";
import { fillMissingYears, toCsv, type YearRecord } from "../domain/series.ts";
import { requireElement } from "./dom.ts";
import { describeSeries, formatPrecipitation, formatTemperature } from "./format.ts";

/** Bereich „Jahresverlauf“: Diagramme, Wertetabelle und Download. */
export class ChartPanel {
  readonly #title = requireElement("chart-station", HTMLElement);
  readonly #content = requireElement("chart-content", HTMLDivElement);
  readonly #message = requireElement("chart-message", HTMLParagraphElement);
  readonly #toggle = requireElement("span-gaps", HTMLInputElement);
  readonly #toggleLabel = requireElement("span-gaps-label", HTMLLabelElement);
  readonly #temperature = requireElement("temperature-canvas", HTMLCanvasElement);
  readonly #precipitation = requireElement("precipitation-canvas", HTMLCanvasElement);
  readonly #caption = requireElement("chart-table-caption", HTMLTableCaptionElement);
  readonly #body = requireElement("chart-table-body", HTMLTableSectionElement);
  #charts: ClimateCharts | null = null;
  #station: Station | null = null;
  #records: readonly YearRecord[] = [];
  #baseline: Period = [1961, 1990];

  constructor() {
    this.#toggle.addEventListener("change", () => {
      void this.#renderCharts();
    });
    requireElement("download", HTMLButtonElement).addEventListener("click", () => {
      this.#download();
    });
  }

  showSeries(station: Station, records: readonly YearRecord[], baseline: Period): void {
    this.#station = station;
    this.#records = records;
    this.#baseline = baseline;
    this.#title.textContent = station.name;
    this.#message.hidden = true;
    this.#content.hidden = false;
    this.#toggleLabel.hidden = fillMissingYears(records).length === records.length;
    this.#temperature.setAttribute("aria-label", describeSeries(station, records));
    this.#precipitation.setAttribute(
      "aria-label",
      `Jahresniederschlag für ${station.name}. Alle Werte stehen in der Tabelle darunter.`,
    );
    void this.#renderCharts();
    this.#renderTable(station, records);
  }

  showMessage(title: string, message: string): void {
    this.#charts?.clear();
    this.#title.textContent = title;
    this.#message.textContent = message;
    this.#message.hidden = false;
    this.#content.hidden = true;
  }

  /** Lädt die Diagrammbibliothek erst hier, damit der Startbereich früher erscheint. */
  async #renderCharts(): Promise<void> {
    if (!this.#charts) {
      const { ClimateCharts } = await import("../chart/climateCharts.ts");
      this.#charts ??= new ClimateCharts(this.#temperature, this.#precipitation);
    }
    if (this.#content.hidden) return;
    this.#charts.render(fillMissingYears(this.#records), this.#baseline, this.#toggle.checked);
  }

  #renderTable(station: Station, records: readonly YearRecord[]): void {
    this.#caption.textContent = `Jahreswerte der Station ${station.name} (${station.id})`;
    this.#body.replaceChildren(
      ...records.toReversed().map((record) => {
        const row = document.createElement("tr");
        const year = document.createElement("th");
        year.scope = "row";
        year.textContent = String(record.year);
        row.append(year);
        row.insertCell().textContent = formatTemperature(record.temperature);
        row.insertCell().textContent = formatPrecipitation(record.precipitation);
        return row;
      }),
    );
  }

  #download(): void {
    if (!this.#station) return;
    // Mit BOM erkennt Excel die Umlaute
    const blob = new Blob(["\uFEFF", toCsv(this.#records)], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `klimachart-${this.#station.id}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }
}
