import { ClimateChart } from "../chart/climateChart.ts";
import type { Station } from "../domain/catalog.ts";
import { fillMissingYears, type YearRecord } from "../domain/series.ts";
import { requireElement } from "./dom.ts";
import { describeSeries, formatElevation, formatValue } from "./format.ts";

/** Bereich „Jahresverlauf“: Status, Stationsdetails, Diagramm und Wertetabelle. */
export class StationPanel {
  readonly #status = requireElement("status", HTMLParagraphElement);
  readonly #toolbar = requireElement("chart-toolbar", HTMLDivElement);
  readonly #info = requireElement("station-info", HTMLDListElement);
  readonly #name = requireElement("station-name", HTMLHeadingElement);
  readonly #toggle = requireElement("span-gaps", HTMLButtonElement);
  readonly #empty = requireElement("chart-empty-state", HTMLDivElement);
  readonly #emptyTitle = requireElement("chart-empty-title", HTMLElement);
  readonly #emptyMessage = requireElement("chart-empty-message", HTMLElement);
  readonly #frame = requireElement("chart-frame", HTMLDivElement);
  readonly #canvas = requireElement("canvas", HTMLCanvasElement);
  readonly #tableDetails = requireElement("chart-table", HTMLDetailsElement);
  readonly #tableCaption = requireElement("chart-table-caption", HTMLTableCaptionElement);
  readonly #tableBody = requireElement("chart-table-body", HTMLTableSectionElement);
  readonly #chart = new ClimateChart(this.#canvas);
  #records: YearRecord[] = [];
  #connectGaps = false;

  constructor() {
    this.#toggle.addEventListener("click", () => {
      this.#connectGaps = !this.#connectGaps;
      this.#toggle.setAttribute("aria-pressed", String(this.#connectGaps));
      this.#chart.render(this.#records, this.#connectGaps);
    });
  }

  setStatus(message: string): void {
    this.#status.textContent = message;
  }

  showStation(station: Station): void {
    this.#name.textContent = station.name;
    this.#info.replaceChildren(
      ...[
        ["ID", station.id],
        ["Bundesland", station.state],
        ["Höhe", formatElevation(station)],
      ].map(([term = "", value = ""]) => {
        const group = document.createElement("div");
        const label = document.createElement("dt");
        const description = document.createElement("dd");
        label.textContent = term;
        description.textContent = value;
        group.append(label, description);
        return group;
      }),
    );
    this.#toolbar.hidden = false;
  }

  showSeries(station: Station, records: readonly YearRecord[]): void {
    this.#records = fillMissingYears(records);
    this.#empty.hidden = true;
    this.#toggle.hidden = false;
    this.#frame.hidden = false;
    this.#tableDetails.hidden = false;
    this.#canvas.setAttribute("aria-label", describeSeries(station, records));
    this.#chart.render(this.#records, this.#connectGaps);
    this.#renderTable(station, records);
  }

  showEmpty(title: string, message: string): void {
    this.#chart.clear();
    this.#toggle.hidden = true;
    this.#frame.hidden = true;
    this.#tableDetails.hidden = true;
    this.#emptyTitle.textContent = title;
    this.#emptyMessage.textContent = message;
    this.#empty.hidden = false;
  }

  #renderTable(station: Station, records: readonly YearRecord[]): void {
    this.#tableCaption.textContent = `Jahreswerte der Station ${station.name} (${station.id})`;
    this.#tableBody.replaceChildren(
      ...records.toReversed().map((record) => {
        const row = document.createElement("tr");
        const year = document.createElement("th");
        year.scope = "row";
        year.textContent = String(record.year);
        row.append(year);
        row.insertCell().textContent = formatValue(record.temperature, "°C");
        row.insertCell().textContent = formatValue(record.precipitation, "mm");
        return row;
      }),
    );
  }
}
