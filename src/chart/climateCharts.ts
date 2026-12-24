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
  type ScriptableContext,
} from "chart.js";
import { decadeMeans, periodMean, type Period } from "../domain/insights.ts";
import type { YearRecord } from "../domain/series.ts";
import {
  describeDifference,
  formatPeriod,
  formatPrecipitation,
  formatTemperature,
} from "../ui/format.ts";
import { stripeColor } from "../ui/stripes.ts";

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

const COLOR_YEARLY = "rgb(214 226 234 / 48%)";
const COLOR_PRECIPITATION = "#3f9d96";
const COLOR_REFERENCE = "#93a7b4";
const COLOR_GRID = "rgb(214 226 234 / 11%)";
const COLOR_TOOLTIP = "#1d3341";
const COLOR_INK = "#eef4f7";
/** Feste Breite, damit gleiche Jahre in beiden Diagrammen genau untereinander stehen. */
const AXIS_WIDTH = 46;

/** Mindestabstand zwischen zwei Jahreszahlen an der Achse in Pixeln. */
const TICK_SPACING = 62;
const TICK_STEPS = [5, 10, 20, 25, 50];
const GRADIENT_STEPS = 24;
/** Stärkere Abweichungen wären auf dunklem Grund kaum zu erkennen. */
const GRADIENT_LIMIT = 1.7;

type Values = (number | null)[];

/**
 * Färbt eine Linie nach ihrer Höhe wie die Klimastreifen: gleiche Farbe, gleiche Abweichung.
 * Die Enden sind aufgehellt, damit sie sich vom dunklen Grund abheben.
 */
function warmthGradient(
  { chart }: ScriptableContext<"line">,
  reference: number,
): CanvasGradient | string {
  const { chartArea, ctx, scales } = chart;
  const scale = scales.y;
  // Vor dem ersten Layout kennt Chart.js die Zeichenfläche noch nicht
  if (!(chartArea as unknown) || !scale) return COLOR_INK;
  const { top, bottom } = chartArea;
  const gradient = ctx.createLinearGradient(0, bottom, 0, top);
  for (let step = 0; step <= GRADIENT_STEPS; step++) {
    const share = step / GRADIENT_STEPS;
    const value = scale.getValueForPixel(bottom + (top - bottom) * share) ?? reference;
    const anomaly = Math.max(-GRADIENT_LIMIT, Math.min(GRADIENT_LIMIT, value - reference));
    gradient.addColorStop(share, stripeColor(anomaly));
  }
  return gradient;
}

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
    Chart.defaults.font.size = 13;
    Chart.defaults.color = COLOR_REFERENCE;
    Object.assign(Chart.defaults.plugins.tooltip, {
      backgroundColor: COLOR_TOOLTIP,
      titleColor: COLOR_INK,
      bodyColor: COLOR_INK,
      footerColor: COLOR_INK,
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
    const temperatures = records.flatMap(({ temperature }) => temperature ?? []);
    const center =
      reference ?? temperatures.reduce((sum, value) => sum + value, 0) / temperatures.length;
    const warmth = (context: ScriptableContext<"line">) => warmthGradient(context, center);
    const options = baseOptions<"line">(labels);
    return new Chart<"line", Values, string>(this.#temperatureCanvas, {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: "Mittel über 10 Jahre",
            data: decadeMeans(records),
            borderColor: warmth,
            backgroundColor: warmth,
            borderWidth: 4,
            pointRadius: 0,
            pointHoverRadius: 5,
            tension: 0.3,
            spanGaps: connectGaps,
          },
          {
            label: "Einzelnes Jahr",
            data: records.map(({ temperature }) => temperature),
            borderColor: COLOR_YEARLY,
            backgroundColor: warmth,
            // Bestimmt auch die Linie in der Legende
            pointBorderColor: COLOR_YEARLY,
            pointBorderWidth: 1.5,
            borderWidth: 1,
            pointRadius: this.#temperatureCanvas.clientWidth / records.length > 6 ? 3 : 0,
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
