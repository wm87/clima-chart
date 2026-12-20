import Chart from "chart.js/auto";
import { normalizeStationId, parseStationCsv } from "./climateData.js";

const canvasEl = document.getElementById("canvas");
const context = canvasEl?.getContext("2d");

let chart = null;
let lastSeries = null;
let currentStationInfo = null;
let spanGapsEnabled = false;
let toolbarEl = null;
let stationInfoEl = null;
let toggleButtonEl = null;
let noDataNoticeEl = document.getElementById("chart-empty-state");
let noDataTitleEl = document.getElementById("chart-empty-title");
let noDataMessageEl = document.getElementById("chart-empty-message");

function getGeoJsonFeatures(source) {
  if (Array.isArray(source?.features)) return source.features;
  if (Array.isArray(source)) return source;
  return [];
}

function findStationInGeoJson(stationId) {
  const normalizedId = normalizeStationId(stationId);
  if (!normalizedId) return null;

  const sources = [
    window.stationen,
    window.ConvKlimaStat,
    window.convKlimaStat,
    window.stationsGeoJson,
    window.geojsonData
  ];

  for (const source of sources) {
    const feature = getGeoJsonFeatures(source).find((candidate) => {
      const properties = candidate?.properties ?? candidate;
      const candidateId =
        properties?.StationsID ??
        properties?.stations_id ??
        properties?.Stations_id ??
        properties?.station_id ??
        properties?.id;
      return normalizeStationId(candidateId) === normalizedId;
    });

    if (feature) return feature.properties ?? feature;
  }

  return null;
}

function extractStationDetails(properties, fallbackId = "") {
  const props = properties?.properties ?? properties ?? {};
  const id =
    props.StationsID ??
    props.stations_id ??
    props.Stations_id ??
    props.station_id ??
    props.id ??
    fallbackId;
  const name =
    props.Ort ??
    props.station_name ??
    props.name ??
    props.NAME ??
    props.Name ??
    props.Stationsname;
  const state =
    props.Bundesland ??
    props.bundesland ??
    props.state ??
    props.STATE ??
    props.State ??
    (props.Ort ? props.Stationsname : undefined);
  const rawHeight =
    props.Hoehe ??
    props.hoehe ??
    props.Stationshoehe ??
    props.stationshoehe ??
    props.StationsHoehe ??
    props.altitude ??
    props.elevation;

  let heightText = "k.A.";
  if (rawHeight !== null && rawHeight !== undefined && String(rawHeight).trim()) {
    const height = Number(String(rawHeight).replace(",", ".").trim());
    heightText = Number.isFinite(height)
      ? `${new Intl.NumberFormat("de-DE").format(height)} m ü. NHN`
      : `${String(rawHeight).trim()} m`;
  }

  return {
    id: String(id ?? "").trim() || "–",
    name: String(name ?? "").trim() || "Unbekannte Station",
    state: String(state ?? "").trim() || "k.A.",
    heightText
  };
}

function appendStationDetail(container, label, value) {
  const item = document.createElement("span");
  item.className = "station-info-detail";

  const labelEl = document.createElement("span");
  labelEl.className = "station-info-label";
  labelEl.textContent = `${label}: `;

  const valueEl = document.createElement("strong");
  valueEl.textContent = value;

  item.append(labelEl, valueEl);
  container.append(item);
}

function renderStationInfoBar() {
  if (!stationInfoEl) return;
  stationInfoEl.replaceChildren();

  if (!currentStationInfo) {
    const prompt = document.createElement("span");
    prompt.className = "station-info-prompt";
    prompt.textContent = "Wählen Sie eine Station auf der Karte.";
    stationInfoEl.append(prompt);
    return;
  }

  const { id, name, state, heightText } = currentStationInfo;
  const nameEl = document.createElement("strong");
  nameEl.className = "station-info-name";
  nameEl.textContent = name;
  stationInfoEl.append(nameEl);

  appendStationDetail(stationInfoEl, "ID", id);
  appendStationDetail(stationInfoEl, "Bundesland", state);
  appendStationDetail(stationInfoEl, "Höhe", heightText);
}

function updateToggleButtonState() {
  if (!toggleButtonEl) return;
  toggleButtonEl.setAttribute("aria-pressed", String(spanGapsEnabled));
  toggleButtonEl.textContent = spanGapsEnabled
    ? "Messlücken verbinden: An"
    : "Messlücken verbinden: Aus";
}

function ensureChartToolbar() {
  if (toolbarEl || !canvasEl?.parentElement) return;

  const toolbar = document.createElement("div");
  toolbar.className = "chart-header-bar";
  toolbar.setAttribute("role", "group");
  toolbar.setAttribute("aria-label", "Stationsdetails und Diagrammoptionen");

  const info = document.createElement("div");
  info.className = "station-info-bar";

  const toggleButton = document.createElement("button");
  toggleButton.type = "button";
  toggleButton.className = "span-gaps-toggle";
  toggleButton.addEventListener("click", () => {
    setSpanGaps(!spanGapsEnabled);
  });

  toolbarEl = toolbar;
  stationInfoEl = info;
  toggleButtonEl = toggleButton;
  renderStationInfoBar();
  updateToggleButtonState();
  toolbar.append(info, toggleButton);

  const insertBefore = noDataNoticeEl ?? canvasEl;
  canvasEl.parentElement.insertBefore(toolbar, insertBefore);
}

function ensureNoDataNotice() {
  if (noDataNoticeEl || !canvasEl?.parentElement) return;

  const notice = document.createElement("div");
  notice.id = "chart-empty-state";
  notice.className = "chart-empty-state";
  notice.setAttribute("role", "status");
  notice.setAttribute("aria-live", "polite");

  const title = document.createElement("strong");
  title.id = "chart-empty-title";
  const message = document.createElement("span");
  message.id = "chart-empty-message";
  notice.append(title, message);

  noDataNoticeEl = notice;
  noDataTitleEl = title;
  noDataMessageEl = message;
  canvasEl.parentElement.insertBefore(notice, canvasEl);
}

function formatValueWithUnit(value, unit, decimals = 1) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return "k.A.";
  }

  const formatted = new Intl.NumberFormat("de-DE", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  }).format(Number(value));
  return `${formatted} ${unit}`;
}

function showNoData(stationProps = null, message = null) {
  chart?.destroy();
  chart = null;
  lastSeries = null;

  if (stationProps) {
    currentStationInfo = extractStationDetails(
      stationProps,
      stationProps.StationsID ?? stationProps.stations_id ?? ""
    );
  }

  ensureChartToolbar();
  ensureNoDataNotice();
  renderStationInfoBar();
  updateToggleButtonState();

  if (noDataTitleEl && noDataMessageEl) {
    if (currentStationInfo) {
      noDataTitleEl.textContent = "Keine Messdaten verfügbar";
      noDataMessageEl.textContent =
        message ?? `Für ${currentStationInfo.name} (${currentStationInfo.id}) liegen keine Daten vor.`;
    } else {
      noDataTitleEl.textContent = "Noch keine Station ausgewählt";
      noDataMessageEl.textContent =
        message ?? "Klicken Sie auf einen Kartenmarker, um den Jahresverlauf zu sehen.";
    }
  }

  if (canvasEl) canvasEl.hidden = true;
  if (noDataNoticeEl) noDataNoticeEl.hidden = false;
}

function buildChart() {
  if (!context || !lastSeries) return;

  ensureChartToolbar();
  ensureNoDataNotice();
  renderStationInfoBar();
  updateToggleButtonState();

  if (noDataNoticeEl) noDataNoticeEl.hidden = true;
  canvasEl.hidden = false;

  const { years, temperatures, precipitation } = lastSeries;
  chart?.destroy();

  chart = new Chart(context, {
    type: "bar",
    data: {
      labels: years,
      datasets: [
        {
          type: "line",
          label: "Temperatur",
          unit: "°C",
          borderColor: "#c75b3b",
          backgroundColor: "#c75b3b",
          borderWidth: 2.5,
          pointRadius: 2.5,
          pointHoverRadius: 5,
          tension: 0.25,
          data: temperatures,
          spanGaps: spanGapsEnabled,
          yAxisID: "y"
        },
        {
          type: "bar",
          label: "Niederschlag",
          unit: "mm",
          backgroundColor: "#83b8c5",
          borderRadius: 3,
          maxBarThickness: 18,
          data: precipitation,
          yAxisID: "y1"
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: {
          position: "top",
          align: "start",
          labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8, padding: 18 }
        },
        tooltip: {
          callbacks: {
            label(context) {
              const label = context.dataset.label || "";
              const unit = context.dataset.unit || (context.dataset.yAxisID === "y1" ? "mm" : "°C");
              return `${label}: ${formatValueWithUnit(context.parsed?.y, unit)}`;
            }
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          title: { display: true, text: "Jahr" }
        },
        y: {
          position: "left",
          title: { display: true, text: "Temperatur (°C)" },
          ticks: { callback: (value) => `${value} °C` }
        },
        y1: {
          position: "right",
          grid: { drawOnChartArea: false },
          title: { display: true, text: "Niederschlag (mm)" },
          ticks: { callback: (value) => `${value} mm` }
        }
      }
    }
  });
}

function renderChart(csvText, stationProps = null) {
  if (!context) return false;

  const series = parseStationCsv(csvText);
  const stationPropsWithFallback =
    stationProps ??
    findStationInGeoJson(series.stationId) ??
    (currentStationInfo &&
    normalizeStationId(currentStationInfo.id) === normalizeStationId(series.stationId)
      ? currentStationInfo
      : null);

  currentStationInfo = extractStationDetails(stationPropsWithFallback, series.stationId);

  if (series.years.length === 0) {
    showNoData(stationPropsWithFallback, "Die Datei enthält keine auswertbaren Jahreswerte.");
    return false;
  }

  lastSeries = series;
  buildChart();
  return true;
}

function setStationInfo(properties) {
  currentStationInfo = properties
    ? extractStationDetails(properties, properties.StationsID ?? properties.stations_id ?? "")
    : null;
  ensureChartToolbar();
  renderStationInfoBar();
}

function setSpanGaps(enabled) {
  spanGapsEnabled = Boolean(enabled);
  updateToggleButtonState();
  if (lastSeries) buildChart();
}

function clearChart(stationProps = null, message = null) {
  showNoData(stationProps, message);
}

export { clearChart, renderChart, setStationInfo, setSpanGaps, showNoData };
