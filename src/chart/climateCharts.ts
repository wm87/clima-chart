import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
  type ChartOptions,
} from "chart.js";
import { decadeMeans, periodMean, type Period } from "../domain/insights.ts";
import type { YearRecord } from "../domain/series.ts";
import {
  describeDifference,
  formatPeriod,
  formatPrecipitation,
  formatTemperature,
} from "../ui/format.ts";

Chart.register(
  BarController,
  BarElement,
  CategoryScale,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
);

const COLOR_TEMPERATURE = "#c75b3b";
const COLOR_PRECIPITATION = "#2b7cb3";
const COLOR_REFERENCE = "#566a7b";
const COLOR_GRID = "#e6ecf0";
const COLOR_INK = "#172b3a";
/** Feste Breite, damit gleiche Jahre in beiden Diagrammen genau untereinander stehen. */
const AXIS_WIDTH = 46;

/** Mindestabstand zwischen zwei Jahreszahlen an der Achse in Pixeln. */
const TICK_SPACING = 62;
const TICK_STEPS = [5, 10, 20, 25, 50];

type Values = (number | null)[];

/** Beschriftet nur runde Jahre, in beiden Diagrammen dieselben. */
function yearTicks(years: readonly string[], width: number): (string | null)[] {
  const yearsPerLabel = (years.length * TICK_SPACING) / Math.max(width, 1);
  const step = TICK_STEPS.find((candidate) => candidate >= yearsPerLabel) ?? 100;
  return years.map((year) => (Number(year) % step === 0 ? year : null));
}

function baseOptions<Type extends "line" | "bar">(years: readonly string[]) {
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: matchMedia("(prefers-reduced-motion: reduce)").matches ? false : { duration: 500 },
    interaction: { mode: "index", intersect: false },
    scales: {
      x: {
        grid: { display: false },
        border: { color: COLOR_GRID },
        ticks: {
          autoSkip: false,
          maxRotation: 0,
          callback(this: { width: number }, _: unknown, index: number) {
            return yearTicks(years, this.width)[index];
          },
        },
      },
      y: {
        border: { display: false },
        grid: { color: COLOR_GRID },
        ticks: { maxTicksLimit: 6 },
        afterFit: (scale: { width: number }) => {
          scale.width = AXIS_WIDTH;
        },
      },
    },
  } as unknown as ChartOptions<Type>;
}

export class ClimateCharts {
  readonly #temperatureCanvas: HTMLCanvasElement;
  readonly #precipitationCanvas: HTMLCanvasElement;
  #charts: Chart[] = [];

  constructor(temperature: HTMLCanvasElement, precipitation: HTMLCanvasElement) {
    this.#temperatureCanvas = temperature;
    this.#precipitationCanvas = precipitation;
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    Chart.defaults.locale = "de-DE";
    Chart.defaults.font.size = 12;
    Chart.defaults.color = COLOR_REFERENCE;
    Object.assign(Chart.defaults.plugins.tooltip, {
      backgroundColor: COLOR_INK,
      cornerRadius: 10,
      padding: 12,
      usePointStyle: true,
      boxPadding: 6,
    });
  }

  render(records: readonly YearRecord[], baseline: Period, connectGaps: boolean): void {
    this.clear();
    const labels = records.map(({ year }) => String(year));
    this.#charts = [
      this.#createTemperature(records, labels, baseline, connectGaps),
      this.#createPrecipitation(records, labels),
    ];
  }

  clear(): void {
    for (const chart of this.#charts) chart.destroy();
    this.#charts = [];
  }

  #createTemperature(
    records: readonly YearRecord[],
    labels: string[],
    baseline: Period,
    connectGaps: boolean,
  ): Chart<"line", Values, string> {
    const reference = periodMean(records, baseline);
    const options = baseOptions<"line">(labels);
    return new Chart<"line", Values, string>(this.#temperatureCanvas, {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: "Mittel über 10 Jahre",
            data: decadeMeans(records),
            borderColor: COLOR_TEMPERATURE,
            backgroundColor: COLOR_TEMPERATURE,
            borderWidth: 3,
            pointRadius: 0,
            pointHoverRadius: 5,
            tension: 0.3,
            spanGaps: connectGaps,
          },
          {
            label: "Einzelnes Jahr",
            data: records.map(({ temperature }) => temperature),
            borderColor: `${COLOR_TEMPERATURE}66`,
            backgroundColor: `${COLOR_TEMPERATURE}99`,
            borderWidth: 1,
            pointRadius: this.#temperatureCanvas.clientWidth / records.length > 6 ? 2.5 : 0,
            pointHoverRadius: 5,
            spanGaps: connectGaps,
          },
          ...(reference === null
            ? []
            : [
                {
                  label: `Mittel ${formatPeriod(baseline)}`,
                  data: records.map(() => reference),
                  borderColor: COLOR_REFERENCE,
                  backgroundColor: COLOR_REFERENCE,
                  borderWidth: 1.5,
                  borderDash: [6, 5],
                  pointRadius: 0,
                  pointHoverRadius: 0,
                },
              ]),
        ],
      },
      options: {
        ...options,
        plugins: {
          legend: {
            align: "start",
            labels: { usePointStyle: true, pointStyle: "line", pointStyleWidth: 26, padding: 18 },
          },
          tooltip: {
            filter: ({ datasetIndex }) => datasetIndex < 2,
            callbacks: {
              label: ({ dataset, parsed }) =>
                `${String(dataset.label)}: ${formatTemperature(parsed.y)}`,
              footer: (items) => {
                const value = items.find(({ datasetIndex }) => datasetIndex === 1)?.parsed.y;
                if (reference === null || value === null || value === undefined) return "";
                const difference = describeDifference(value - reference);
                const relation = difference === "genauso warm" ? "wie" : "als";
                return `${difference} ${relation} ${formatPeriod(baseline)}`;
              },
            },
          },
        },
      },
    });
  }

  #createPrecipitation(
    records: readonly YearRecord[],
    labels: string[],
  ): Chart<"bar", Values, string> {
    return new Chart<"bar", Values, string>(this.#precipitationCanvas, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "Niederschlag",
            data: records.map(({ precipitation }) => precipitation),
            backgroundColor: COLOR_PRECIPITATION,
            borderRadius: { topLeft: 3, topRight: 3 },
            maxBarThickness: 14,
          },
        ],
      },
      options: {
        ...baseOptions<"bar">(labels),
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: ({ parsed }) => `Niederschlag: ${formatPrecipitation(parsed.y)}`,
            },
          },
        },
      },
    });
  }
}
