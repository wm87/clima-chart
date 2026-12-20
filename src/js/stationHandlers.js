import L from "leaflet";
import { MarkerClusterGroup } from "leaflet.markercluster";
import { clearChart, renderChart, setStationInfo } from "./chartHandler.js";
import { normalizeStationId, stationIdFromFilename } from "./climateData.js";

const DATA_FILE_SUFFIX = ".csv";
const MEASUREMENTS_BASE_PATH = "/data/measurements/";

let mapInstance = null;
let stationsLayer = null;
let allStationFeatures = [];
let markerByStationId = new Map();
let selectedStationId = null;
let onlyWithDataFilter = false;
let externalOnStationSelect = null;
let stationLoadSequence = 0;
let stationFileById = new Map();
let stationsWithDataSet = new Set();
let filterCountEl = null;
let filterCheckboxEl = null;
let legendControlInstance = null;

function getFeatureStationId(feature) {
  const properties = feature?.properties ?? {};
  return normalizeStationId(
    properties.StationsID ??
      properties.STATIONS_ID ??
      properties.station_id ??
      properties.id
  );
}

function rebuildDataIndex() {
  stationFileById = new Map();
  stationsWithDataSet = new Set();

  const filenames = Array.isArray(window.array4DataNames) ? window.array4DataNames : [];
  for (const filename of filenames) {
    if (typeof filename !== "string") continue;
    const trimmed = filename.trim();
    if (!trimmed.toLowerCase().endsWith(DATA_FILE_SUFFIX)) continue;

    const stationId = stationIdFromFilename(trimmed);
    if (!stationId) continue;

    const existing = stationFileById.get(stationId);
    if (!existing || trimmed.localeCompare(existing) > 0) {
      stationFileById.set(stationId, trimmed);
    }
    stationsWithDataSet.add(stationId);
  }
}

function getDataFilenameForStation(rawId) {
  const stationId = normalizeStationId(rawId);
  return stationId ? stationFileById.get(stationId) ?? null : null;
}

function hasStationData(rawId) {
  const stationId = normalizeStationId(rawId);
  return stationId ? stationsWithDataSet.has(stationId) : false;
}

function getStationStyle(feature) {
  const stationId = getFeatureStationId(feature);
  const hasData = hasStationData(stationId);
  const isSelected = selectedStationId !== null && stationId === selectedStationId;

  if (isSelected) {
    return {
      radius: 8,
      fillColor: "#2464a4",
      color: "#0f172a",
      weight: 2.5,
      opacity: 1,
      fillOpacity: 0.95
    };
  }

  if (hasData) {
    return {
      radius: 6,
      fillColor: "#17836e",
      color: "#145b51",
      weight: 1.5,
      opacity: 1,
      fillOpacity: 0.85
    };
  }

  return {
    radius: 5,
    fillColor: "#c26b58",
    color: "#7f1d1d",
    weight: 1.2,
    opacity: 0.9,
    fillOpacity: 0.72
  };
}

function getStationDivIcon(feature) {
  const stationId = getFeatureStationId(feature);
  const isSelected = selectedStationId !== null && stationId === selectedStationId;
  const iconClass = isSelected
    ? "station-pin--selected"
    : hasStationData(stationId)
      ? "station-pin--available"
      : "station-pin--missing";
  const size = isSelected ? 18 : 13;

  return L.divIcon({
    className: "station-pin-icon",
    html: `<span class="station-pin ${iconClass}"></span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    tooltipAnchor: [0, -size / 2]
  });
}

function applyMarkerVisualState(marker, feature) {
  if (!marker || !feature) return;
  if (typeof marker.setIcon === "function") {
    marker.setIcon(getStationDivIcon(feature));
  } else if (typeof marker.setStyle === "function") {
    marker.setStyle(getStationStyle(feature));
  }
}

function updateFilterCounter() {
  if (!filterCountEl) return;

  const totalStations = allStationFeatures.length;
  let stationsWithCsv = 0;
  let visibleStations = 0;

  for (const feature of allStationFeatures) {
    const hasData = hasStationData(getFeatureStationId(feature));
    if (hasData) stationsWithCsv += 1;
    if (!onlyWithDataFilter || hasData) visibleStations += 1;
  }

  filterCountEl.textContent =
    `(${stationsWithCsv} mit CSV / ${totalStations} gesamt · sichtbar: ${visibleStations})`;
}

function applyStationFilter() {
  if (!mapInstance || !stationsLayer) {
    updateFilterCounter();
    return;
  }

  stationsLayer.clearLayers();
  const visibleMarkers = [];

  for (const feature of allStationFeatures) {
    const stationId = getFeatureStationId(feature);
    if (onlyWithDataFilter && !hasStationData(stationId)) continue;

    const marker = markerByStationId.get(stationId);
    if (!marker) continue;
    applyMarkerVisualState(marker, feature);
    visibleMarkers.push(marker);
  }

  if (typeof stationsLayer.addLayers === "function") {
    stationsLayer.addLayers(visibleMarkers);
  } else {
    for (const marker of visibleMarkers) stationsLayer.addLayer(marker);
  }

  updateFilterCounter();
}

function setActiveStation(rawId) {
  selectedStationId = normalizeStationId(rawId) || null;
  if (!stationsLayer) return;

  stationsLayer.eachLayer((layer) => {
    if (layer?.feature) applyMarkerVisualState(layer, layer.feature);
  });
}

function setStatusMessage(message) {
  const statusEl = document.getElementById("status");
  if (statusEl) statusEl.textContent = message;
}

async function loadStationChart(stationId, placeName, filename, featureProperties) {
  const requestId = ++stationLoadSequence;
  setStationInfo(featureProperties);

  if (!filename) {
    const message = `Keine Messdaten verfügbar – für ${placeName} (${stationId}) liegen keine CSV-Daten vor.`;
    clearChart(featureProperties, message);
    setStatusMessage(`${placeName} (${stationId}): Keine CSV-Messdaten vorhanden.`);
    return;
  }

  const url = `${MEASUREMENTS_BASE_PATH}${encodeURIComponent(filename)}`;
  setStatusMessage(`Lade Messdaten für ${placeName} (${stationId}) …`);

  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const csvText = await response.text();
    if (requestId !== stationLoadSequence) return;

    const hasData = renderChart(csvText, featureProperties);
    setStatusMessage(
      hasData
        ? `${placeName} (${stationId}) · ${filename}`
        : `Für ${placeName} (${stationId}) enthält die Datei keine auswertbaren Jahreswerte.`
    );
  } catch (error) {
    if (requestId !== stationLoadSequence) return;

    const message = `Die Messdaten für ${placeName} (${stationId}) konnten nicht geladen werden: ${error.message}`;
    clearChart(featureProperties, message);
    setStatusMessage(message);
  }
}

function createFilterControl() {
  const FilterControl = L.Control.extend({
    options: { position: "topright" },
    onAdd() {
      const container = L.DomUtil.create(
        "div",
        "leaflet-bar leaflet-control dwd-filter-control"
      );
      const label = L.DomUtil.create("label", "dwd-filter-label", container);
      const checkbox = L.DomUtil.create("input", "", label);
      checkbox.type = "checkbox";
      checkbox.checked = onlyWithDataFilter;
      filterCheckboxEl = checkbox;

      const text = L.DomUtil.create("span", "dwd-filter-text", label);
      text.textContent = "Nur Stationen mit CSV-Daten";

      filterCountEl = L.DomUtil.create("div", "dwd-filter-count", container);
      L.DomEvent.disableClickPropagation(container);
      L.DomEvent.disableScrollPropagation(container);
      L.DomEvent.on(checkbox, "change", (event) => {
        onlyWithDataFilter = Boolean(event.target.checked);
        applyStationFilter();
      });

      updateFilterCounter();
      return container;
    }
  });

  return new FilterControl();
}

function createLegendControl() {
  const LegendControl = L.Control.extend({
    options: { position: "bottomright" },
    onAdd() {
      const container = L.DomUtil.create(
        "div",
        "leaflet-bar leaflet-control dwd-legend-control"
      );
      const title = L.DomUtil.create("div", "dwd-legend-title", container);
      title.textContent = "Kartenlegende";

      const items = [
        { className: "available", label: "Messdaten verfügbar" },
        { className: "missing", label: "Keine Messdatei" },
        { className: "selected", label: "Ausgewählte Station" }
      ];

      for (const item of items) {
        const row = L.DomUtil.create("div", "dwd-legend-row", container);
        const swatch = L.DomUtil.create(
          "span",
          `dwd-legend-swatch dwd-legend-swatch--${item.className}`,
          row
        );
        swatch.setAttribute("aria-hidden", "true");

        const text = L.DomUtil.create("span", "dwd-legend-label", row);
        text.textContent = item.label;
      }

      L.DomEvent.disableClickPropagation(container);
      L.DomEvent.disableScrollPropagation(container);
      return container;
    }
  });

  return new LegendControl();
}

function buildStationMarkers(geoJsonData, onStationSelect) {
  markerByStationId = new Map();
  allStationFeatures = [];

  for (const feature of geoJsonData.features) {
    if (!feature?.geometry) continue;

    const stationId = getFeatureStationId(feature);
    if (!stationId) continue;
    allStationFeatures.push(feature);

    const layer = L.geoJSON(feature, {
      pointToLayer(currentFeature, latlng) {
        return L.marker(latlng, { icon: getStationDivIcon(currentFeature) });
      },
      onEachFeature(currentFeature, featureLayer) {
        const properties = currentFeature.properties ?? {};
        const placeName =
          properties.Ort ??
          properties.Stationsname ??
          properties.name ??
          `Station ${stationId}`;
        const state = properties.Ort && properties.Stationsname ? properties.Stationsname : "";
        const height = properties.Hoehe ? `${properties.Hoehe} m` : "";
        const filename = getDataFilenameForStation(stationId);
        const details = [state, height, filename ? "CSV" : null].filter(Boolean);
        const tooltipText = details.length
          ? `${placeName} (${stationId}) · ${details.join(" · ")}`
          : `${placeName} (${stationId})`;
        const tooltip = document.createElement("span");
        tooltip.textContent = tooltipText;
        featureLayer.bindTooltip(tooltip, { direction: "top" });

        featureLayer.on("click", () => {
          setActiveStation(stationId);
          const selection = {
            stationId,
            placeName,
            feature: currentFeature,
            hasData: Boolean(filename),
            fileName: filename
          };
          void loadStationChart(stationId, placeName, filename, properties);
          onStationSelect?.(selection);
        });
      }
    });

    const marker = layer.getLayers()[0] ?? layer;
    marker.feature = feature;
    markerByStationId.set(stationId, marker);
  }
}

async function resolveGeoJsonSource(explicitGeoJson) {
  if (explicitGeoJson && Array.isArray(explicitGeoJson.features)) {
    return explicitGeoJson;
  }

  const candidates = [
    window.stationen,
    window.ConvKlimaStat,
    window.convKlimaStat,
    window.geojson,
    window.stationsGeoJson
  ];
  const candidate = candidates.find((source) => Array.isArray(source?.features));
  if (candidate) return candidate;

  const response = await fetch("/js/ConvKlimaStat.geojson");
  if (!response.ok) throw new Error(`GeoJSON HTTP ${response.status}`);
  const data = await response.json();
  if (!Array.isArray(data?.features)) {
    throw new TypeError("Die Stations-GeoJSON enthält keine Feature-Liste.");
  }
  return data;
}

function createStationsLayer() {
  return new MarkerClusterGroup({ chunkedLoading: true, maxClusterRadius: 50 });
}

async function initStationLayer(map, geoJsonData, onStationSelect) {
  if (!map) throw new TypeError("A Leaflet map is required to initialize stations.");

  mapInstance = map;
  externalOnStationSelect = typeof onStationSelect === "function" ? onStationSelect : null;
  rebuildDataIndex();

  if (stationsLayer) mapInstance.removeLayer(stationsLayer);
  stationsLayer = createStationsLayer().addTo(mapInstance);

  if (!filterCheckboxEl) createFilterControl().addTo(mapInstance);
  if (!legendControlInstance) legendControlInstance = createLegendControl().addTo(mapInstance);

  const resolvedGeoJson = await resolveGeoJsonSource(geoJsonData);
  buildStationMarkers(resolvedGeoJson, externalOnStationSelect);
  applyStationFilter();
  return stationsLayer;
}

function refreshDataIndex() {
  rebuildDataIndex();
  applyStationFilter();
}

export {
  applyStationFilter,
  getDataFilenameForStation,
  getStationStyle,
  hasStationData,
  initStationLayer,
  normalizeStationId,
  refreshDataIndex,
  setActiveStation
};
