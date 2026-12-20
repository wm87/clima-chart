(function () {
  "use strict";

  const DATA_FILE_SUFFIX = ".csv";
  const MEASUREMENTS_BASE_PATH = "/data/measurements/";

  let mapInstance = null;
  let stationsLayer = null;
  let allStationFeatures = [];
  let markerByStationId = new Map();
  let selectedStationId = null;
  let onlyWithDataFilter = false;
  let externalOnStationSelect = null;

  let stationFileById = new Map();
  let stationsWithDataSet = new Set();

  let filterCountEl = null;
  let filterCheckboxEl = null;
  let legendControlInstance = null;

  function normalizeStationId(rawId) {
    if (rawId === null || rawId === undefined) return "";
    const digitsOnly = String(rawId).trim().replace(/\D+/g, "");
    if (!digitsOnly) return "";
    return digitsOnly.padStart(5, "0");
  }

  function getFeatureStationId(feature) {
    const props = (feature && feature.properties) || {};
    return normalizeStationId(
      props.StationsID ?? props.STATIONS_ID ?? props.station_id ?? props.id
    );
  }

  function extractStationIdFromFilename(filename) {
    if (typeof filename !== "string") return "";
    const cleanName = filename.trim();
    if (!cleanName.toLowerCase().endsWith(DATA_FILE_SUFFIX)) return "";

    const withoutExt = cleanName.slice(0, -DATA_FILE_SUFFIX.length);
    const parts = withoutExt.split("_");
    const lastPart = parts[parts.length - 1] || "";
    return normalizeStationId(lastPart);
  }

  function rebuildDataIndex() {
    stationFileById = new Map();
    stationsWithDataSet = new Set();

    const names = Array.isArray(window.array4DataNames)
      ? window.array4DataNames
      : [];

    for (let i = 0; i < names.length; i += 1) {
      const fileName = names[i];
      if (typeof fileName !== "string") continue;

      const trimmed = fileName.trim();
      if (!trimmed.toLowerCase().endsWith(DATA_FILE_SUFFIX)) continue;

      const stationId = extractStationIdFromFilename(trimmed);
      if (!stationId) continue;

      const existing = stationFileById.get(stationId);
      if (!existing || trimmed.localeCompare(existing) > 0) {
        stationFileById.set(stationId, trimmed);
      }
      stationsWithDataSet.add(stationId);
    }
  }

  function getDataFilenameForStation(rawId) {
    const normId = normalizeStationId(rawId);
    if (!normId) return null;
    return stationFileById.get(normId) || null;
  }

  function hasStationData(rawId) {
    const normId = normalizeStationId(rawId);
    if (!normId) return false;
    return stationsWithDataSet.has(normId);
  }

  function getStationStyle(feature) {
    const stationId = getFeatureStationId(feature);
    const hasData = hasStationData(stationId);
    const isSelected = selectedStationId !== null && stationId === selectedStationId;

    if (isSelected) {
      return {
        radius: 8,
        fillColor: "#1d4ed8",
        color: "#0f172a",
        weight: 2.5,
        opacity: 1,
        fillOpacity: 0.95
      };
    }

    if (hasData) {
      return {
        radius: 6,
        fillColor: "#16a34a",
        color: "#14532d",
        weight: 1.5,
        opacity: 1,
        fillOpacity: 0.85
      };
    }

    return {
      radius: 5,
      fillColor: "#dc2626",
      color: "#7f1d1d",
      weight: 1.2,
      opacity: 0.9,
      fillOpacity: 0.72
    };
  }

  function getStationDivIcon(feature) {
    const style = getStationStyle(feature);
    const size = (style.radius || 6) * 2;
    const borderWidth = style.weight || 1.5;

    return L.divIcon({
      className: "station-pin-icon",
      html: `<span style="
        display:block;
        width:${size}px;
        height:${size}px;
        border-radius:50%;
        background:${style.fillColor};
        border:${borderWidth}px solid ${style.color};
        opacity:${style.fillOpacity ?? 0.9};
        box-sizing:border-box;
      "></span>`,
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

    for (let i = 0; i < allStationFeatures.length; i += 1) {
      const feature = allStationFeatures[i];
      const stationId = getFeatureStationId(feature);
      const hasData = hasStationData(stationId);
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
    for (let i = 0; i < allStationFeatures.length; i += 1) {
      const feature = allStationFeatures[i];
      const stationId = getFeatureStationId(feature);

      if (onlyWithDataFilter && !hasStationData(stationId)) {
        continue;
      }

      const marker = markerByStationId.get(stationId);
      if (marker) {
        applyMarkerVisualState(marker, feature);
        visibleMarkers.push(marker);
      }
    }

    if (typeof stationsLayer.addLayers === "function") {
      stationsLayer.addLayers(visibleMarkers);
    } else {
      for (let i = 0; i < visibleMarkers.length; i += 1) {
        stationsLayer.addLayer(visibleMarkers[i]);
      }
    }

    updateFilterCounter();
  }

  function setActiveStation(rawId) {
    selectedStationId = normalizeStationId(rawId) || null;
    if (!stationsLayer) return;

    stationsLayer.eachLayer((layer) => {
      if (layer && layer.feature) {
        applyMarkerVisualState(layer, layer.feature);
      }
    });
  }

  function setStatusMessage(msg) {
    const statusEl = document.getElementById("status");
    if (statusEl) {
      statusEl.textContent = msg;
    }
  }

  function clearExistingChart(featureProps, message) {
    if (typeof window.clearChart === "function") {
      window.clearChart(featureProps, message);
    } else if (typeof window.showNoData === "function") {
      window.showNoData(featureProps, message);
    }
  }

  async function loadStationChart(stationId, placeName, fileName, featureProps = null) {
    if (typeof window.setStationInfo === "function" && featureProps) {
      window.setStationInfo(featureProps);
    }

    // Nur wenn keine CSV-Datei vorhanden ist, Chart löschen
    if (!fileName) {
      const msg = `Keine Messdaten verfügbar – für ${placeName} (${stationId}) liegen keine CSV-Daten vor.`;
      clearExistingChart(featureProps, msg);
      setStatusMessage(`${placeName} (${stationId}): Keine CSV-Messdaten vorhanden.`);
      return;
    }

    const url = `${MEASUREMENTS_BASE_PATH}${encodeURIComponent(fileName)}`;
    setStatusMessage(`Lade Messdaten für ${placeName} (${stationId})...`);

    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const csvText = await response.text();
      if (typeof window.renderChart === "function") {
        window.renderChart(csvText, featureProps);
      }
      setStatusMessage(`${placeName} (${stationId}) · ${fileName}`);
    } catch (err) {
      // Bei Stationen mit CSV-Datei Chart bei Fehler nicht löschen
      setStatusMessage(
        `Fehler beim Laden der CSV-Daten für ${placeName} (${stationId}): ${err.message}`
      );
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
        container.style.background = "#ffffff";
        container.style.padding = "8px 10px";
        container.style.borderRadius = "6px";
        container.style.boxShadow = "0 1px 6px rgba(0,0,0,0.2)";
        container.style.fontFamily = "system-ui, -apple-system, sans-serif";
        container.style.fontSize = "12px";
        container.style.lineHeight = "1.4";
        container.style.color = "#111827";

        const label = L.DomUtil.create("label", "", container);
        label.style.display = "flex";
        label.style.alignItems = "center";
        label.style.gap = "6px";
        label.style.cursor = "pointer";
        label.style.margin = "0";

        const checkbox = L.DomUtil.create("input", "", label);
        checkbox.type = "checkbox";
        checkbox.checked = onlyWithDataFilter;
        checkbox.style.margin = "0";
        checkbox.style.cursor = "pointer";
        filterCheckboxEl = checkbox;

        const textSpan = L.DomUtil.create("span", "", label);
        textSpan.textContent = "Nur Stationen mit CSV-Daten";
        textSpan.style.fontWeight = "600";

        const countSpan = L.DomUtil.create("div", "dwd-filter-count", container);
        countSpan.style.marginTop = "4px";
        countSpan.style.fontSize = "11px";
        countSpan.style.color = "#4b5563";
        filterCountEl = countSpan;

        L.DomEvent.disableClickPropagation(container);
        L.DomEvent.disableScrollPropagation(container);

        L.DomEvent.on(checkbox, "change", (ev) => {
          onlyWithDataFilter = Boolean(ev.target.checked);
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
        container.style.background = "#ffffff";
        container.style.padding = "8px 10px";
        container.style.borderRadius = "6px";
        container.style.boxShadow = "0 1px 6px rgba(0,0,0,0.2)";
        container.style.fontFamily = "system-ui, -apple-system, sans-serif";
        container.style.fontSize = "12px";
        container.style.lineHeight = "1.45";
        container.style.color = "#111827";

        const title = L.DomUtil.create("div", "", container);
        title.textContent = "Legende";
        title.style.fontWeight = "700";
        title.style.marginBottom = "4px";

        const items = [
          { color: "#16a34a", label: "CSV-Messdaten vorhanden" },
          { color: "#dc2626", label: "Keine CSV-Messdaten" },
          { color: "#1d4ed8", label: "Ausgewählte Station" }
        ];

        for (let i = 0; i < items.length; i += 1) {
          const item = items[i];
          const row = L.DomUtil.create("div", "", container);
          row.style.display = "flex";
          row.style.alignItems = "center";
          row.style.gap = "7px";

          const swatch = L.DomUtil.create("span", "", row);
          swatch.style.display = "inline-block";
          swatch.style.width = "10px";
          swatch.style.height = "10px";
          swatch.style.borderRadius = "50%";
          swatch.style.background = item.color;
          swatch.style.flexShrink = "0";

          const text = L.DomUtil.create("span", "", row);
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

    const features =
      geoJsonData && Array.isArray(geoJsonData.features)
        ? geoJsonData.features
        : [];

    for (let i = 0; i < features.length; i += 1) {
      const feature = features[i];
      if (!feature || !feature.geometry) continue;

      const stationId = getFeatureStationId(feature);
      if (!stationId) continue;

      allStationFeatures.push(feature);

      const layer = L.geoJSON(feature, {
        pointToLayer(feat, latlng) {
          return L.marker(latlng, { icon: getStationDivIcon(feat) });
        },
        onEachFeature(feat, featureLayer) {
          const featProps = feat.properties || {};
          const placeName =
            featProps.Ort ||
            featProps.Stationsname ||
            featProps.name ||
            `Station ${stationId}`;
          const bundesland =
            featProps.Ort && featProps.Stationsname ? featProps.Stationsname : "";
          const hoehe = featProps.Hoehe ? `${featProps.Hoehe} m` : "";
          const dataFile = getDataFilenameForStation(stationId);

          const metaParts = [bundesland, hoehe, dataFile ? "CSV" : null].filter(Boolean);
          const tooltipText = metaParts.length
            ? `${placeName} (${stationId}) · ${metaParts.join(" · ")}`
            : `${placeName} (${stationId})`;

          featureLayer.bindTooltip(tooltipText, { direction: "top" });

          featureLayer.on("click", () => {
            setActiveStation(stationId);
            const payload = {
              stationId,
              placeName,
              feature: feat,
              hasData: Boolean(dataFile),
              fileName: dataFile
            };
            loadStationChart(stationId, placeName, dataFile, featProps);
            if (typeof onStationSelect === "function") {
              onStationSelect(payload);
            }
          });
        }
      });

      const innerMarker = layer.getLayers()[0] || layer;
      innerMarker.feature = feature;
      markerByStationId.set(stationId, innerMarker);
    }
  }

  function resolveGeoJsonSource(explicitGeoJson) {
    if (explicitGeoJson && Array.isArray(explicitGeoJson.features)) {
      return Promise.resolve(explicitGeoJson);
    }

    const candidates = [
      window.ConvKlimaStat,
      window.convKlimaStat,
      window.geojson,
      window.stationsGeoJson
    ];

    for (let i = 0; i < candidates.length; i += 1) {
      const candidate = candidates[i];
      if (candidate && Array.isArray(candidate.features)) {
        return Promise.resolve(candidate);
      }
    }

    return fetch("js/ConvKlimaStat.geojson").then((res) => {
      if (!res.ok) {
        throw new Error(`GeoJSON HTTP ${res.status}`);
      }
      return res.json();
    });
  }

  function createStationsLayer() {
    if (typeof L.markerClusterGroup === "function") {
      return L.markerClusterGroup({
        chunkedLoading: true,
        maxClusterRadius: 50
      });
    }
    return L.layerGroup();
  }

  function initStationLayer(map, geoJsonData, onStationSelect) {
    if (!map || typeof L === "undefined") return null;

    mapInstance = map;
    if (typeof onStationSelect === "function") {
      externalOnStationSelect = onStationSelect;
    }

    rebuildDataIndex();

    if (stationsLayer) {
      mapInstance.removeLayer(stationsLayer);
    }
    stationsLayer = createStationsLayer().addTo(mapInstance);

    if (!filterCheckboxEl) {
      createFilterControl().addTo(mapInstance);
    }

    if (!legendControlInstance) {
      legendControlInstance = createLegendControl().addTo(mapInstance);
    }

    resolveGeoJsonSource(geoJsonData)
      .then((resolvedGeoJson) => {
        buildStationMarkers(resolvedGeoJson, externalOnStationSelect);
        applyStationFilter();
      })
      .catch((err) => {
        setStatusMessage(`Fehler beim Laden der Stations-GeoJSON: ${err.message}`);
      });

    return stationsLayer;
  }

  function refreshDataIndex() {
    rebuildDataIndex();
    applyStationFilter();
  }

  window.StationHandlers = {
    initStationLayer,
    refreshDataIndex,
    normalizeStationId,
    getDataFilenameForStation,
    hasStationData,
    getStationStyle,
    setActiveStation,
    applyStationFilter
  };

  window.addEventListener("DOMContentLoaded", () => {
    if (window.map && window.StationHandlers && !stationsLayer) {
      initStationLayer(window.map, null, externalOnStationSelect);
    }
  });
})();