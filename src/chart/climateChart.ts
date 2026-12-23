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
  type ChartConfiguration,
} from "chart.js";
import type { YearRecord } from "../domain/series.ts";
import { formatValue } from "../ui/format.ts";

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

type ClimateConfiguration = ChartConfiguration<"bar" | "line", (number | null)[], string>;

const UNITS = ["°C", "mm"] as const;

function createConfiguration(
  records: readonly YearRecord[],
  connectGaps: boolean,
): ClimateConfiguration {
  return {
    type: "bar",
    data: {
      labels: records.map((record) => String(record.year)),
      datasets: [
        {
          type: "line",
          label: "Temperatur",
          borderColor: "#c75b3b",
          backgroundColor: "#c75b3b",
          borderWidth: 2.5,
          pointRadius: 2.5,
          pointHoverRadius: 5,
          tension: 0.25,
          data: records.map((record) => record.temperature),
          spanGaps: connectGaps,
          yAxisID: "temperature",
        },
        {
          type: "bar",
          label: "Niederschlag",
          backgroundColor: "#83b8c5",
          borderRadius: 3,
          maxBarThickness: 18,
          data: records.map((record) => record.precipitation),
          yAxisID: "precipitation",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: matchMedia("(prefers-reduced-motion: reduce)").matches ? false : { duration: 400 },
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: {
          align: "start",
          labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8, padding: 18 },
        },
        tooltip: {
          callbacks: {
            label: ({ dataset, datasetIndex, parsed }) =>
              `${dataset.label}: ${formatValue(parsed.y, UNITS[datasetIndex] ?? "")}`,
          },
        },
      },
      scales: {
        x: { grid: { display: false }, title: { display: true, text: "Jahr" } },
        temperature: {
          position: "left",
          title: { display: true, text: "Temperatur (°C)" },
        },
        precipitation: {
          position: "right",
          beginAtZero: true,
          grid: { drawOnChartArea: false },
          title: { display: true, text: "Niederschlag (mm)" },
        },
      },
    },
  };
}

export class ClimateChart {
  readonly #canvas: HTMLCanvasElement;
  #chart: Chart<"bar" | "line", (number | null)[], string> | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.#canvas = canvas;
  }

  render(records: readonly YearRecord[], connectGaps: boolean): void {
    this.clear();
    this.#chart = new Chart(this.#canvas, createConfiguration(records, connectGaps));
  }

  clear(): void {
    this.#chart?.destroy();
    this.#chart = null;
  }
}
