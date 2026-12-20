// chartHandler.js
(function () {
    "use strict";

    const canvasEl = document.getElementById("canvas");
    const ctx = canvasEl ? canvasEl.getContext("2d") : null;

    let chart = null;
    let lastSeries = null;
    let currentStationInfo = null;
    let spanGapsEnabled = false;
    let headerBarEl = null;
    let stationInfoEl = null;
    let toggleButtonEl = null;
    let noDataNoticeEl = null;

    function parseMissingOrNumber(rawVal) {
        if (rawVal === null || rawVal === undefined) return null;
        const cleaned = String(rawVal).trim();
        if (
            !cleaned ||
            cleaned.toLowerCase() === "k.a." ||
            cleaned.toLowerCase() === "na" ||
            cleaned.toLowerCase() === "nan" ||
            cleaned.toLowerCase() === "null"
        ) {
            return null;
        }

        const normalized = cleaned.replace(",", ".");
        const num = Number(normalized);
        if (!Number.isFinite(num) || num <= -999) {
            return null;
        }
        return num;
    }

    function looksLikeHeader(cells) {
        if (!Array.isArray(cells) || cells.length < 2) return false;
        const firstTwo = `${cells[0] ?? ""} ${cells[1] ?? ""}`.toLowerCase();
        if (
            firstTwo.includes("stations_id") ||
            firstTwo.includes("stationsid") ||
            firstTwo.includes("jahr") ||
            firstTwo.includes("year") ||
            firstTwo.includes("datum") ||
            firstTwo.includes("date")
        ) {
            return true;
        }
        return !/^\d{4}$/.test(String(cells[1] ?? "").trim());
    }

    function formatValueWithUnit(val, unit, decimals = 1) {
        if (val === null || val === undefined || !Number.isFinite(Number(val))) {
            return "k.A.";
        }
        const formatted = Number(val).toFixed(decimals).replace(".", ",");
        return `${formatted} ${unit}`;
    }

    function normalizeStationId(rawId) {
        if (rawId === null || rawId === undefined) return "";
        const digits = String(rawId).trim().replace(/^0+/, "");
        return digits || "0";
    }

    function collectGeoJsonSources() {
        const sources = [];
        const knownKeys = [
            "ConvKlimaStat",
            "klimaStations",
            "stationsGeoJson",
            "geojsonData"
        ];

        for (const key of knownKeys) {
            if (window[key]) sources.push(window[key]);
        }

        for (const key of Object.keys(window)) {
            try {
                const val = window[key];
                if (!val || typeof val !== "object") continue;
                if (Array.isArray(val.features) && val.features.length > 0) {
                    const sampleProps = val.features[0]?.properties;
                    if (
                        sampleProps &&
                        ("StationsID" in sampleProps || "Ort" in sampleProps || "Hoehe" in sampleProps)
                    ) {
                        sources.push(val);
                    }
                }
            } catch (_) {
                // Geschützte oder nicht lesbare Window-Properties ignorieren
            }
        }

        return sources;
    }

    function findStationInGeoJson(stationId) {
        const targetNorm = normalizeStationId(stationId);
        if (!targetNorm) return null;

        const candidates = collectGeoJsonSources();

        for (const source of candidates) {
            const features = Array.isArray(source)
                ? source
                : Array.isArray(source?.features)
                    ? source.features
                    : null;
            if (!features) continue;

            for (const feat of features) {
                const props = feat?.properties || feat;
                if (!props || typeof props !== "object") continue;

                const rawCandidateId =
                    props.StationsID ??
                    props.stations_id ??
                    props.STATIONS_ID ??
                    props.station_id ??
                    props.id;

                if (normalizeStationId(rawCandidateId) === targetNorm) {
                    return props;
                }
            }
        }
        return null;
    }

    function extractStationDetails(props, fallbackId = "") {
        const p = props && typeof props === "object" ? props : {};

        const id =
            p.StationsID ??
            p.stations_id ??
            p.STATIONS_ID ??
            p.station_id ??
            fallbackId ??
            "–";

        // Im GeoJSON steht der Ort in "Ort" und das Bundesland in "Stationsname"
        const name =
            p.Ort ??
            p.ort ??
            p.Stationsname ??
            p.stationsname ??
            p.StationsName ??
            p.Name ??
            p.name ??
            "Unbekannte Station";

        const state =
            p.Bundesland ??
            p.bundesland ??
            p.Stationsname ??
            p.stationsname ??
            p.State ??
            p.state ??
            "k.A.";

        const rawHeight =
            p.Hoehe ??
            p.hoehe ??
            p.Stationshoehe ??
            p.stationshoehe ??
            p.StationsHoehe ??
            p.altitude ??
            p.elevation;

        let heightText = "k.A.";
        if (rawHeight !== null && rawHeight !== undefined && String(rawHeight).trim() !== "") {
            const parsedHeight = Number(String(rawHeight).replace(",", ".").trim());
            heightText = Number.isFinite(parsedHeight)
                ? `${String(parsedHeight).replace(".", ",")} m ü. NHN`
                : `${String(rawHeight).trim()} m`;
        }

        return {
            id: String(id).trim() || "–",
            name: String(name).trim() || "Unbekannte Station",
            state: String(state).trim() || "k.A.",
            heightText
        };
    }

    function renderStationInfoBar() {
        if (!stationInfoEl) return;

        if (!currentStationInfo) {
            stationInfoEl.innerHTML =
                '<span style="color:#64748b;">Keine Station ausgewählt – klicke auf einen Marker auf der Karte.</span>';
            return;
        }

        const { id, name, state, heightText } = currentStationInfo;
        stationInfoEl.innerHTML = [
            `<strong style="font-size:14px;color:#0f172a;">${escapeHtml(name)}</strong>`,
            `<span style="color:#475569;">ID: <strong>${escapeHtml(id)}</strong></span>`,
            `<span style="color:#475569;">Bundesland: <strong>${escapeHtml(state)}</strong></span>`,
            `<span style="color:#475569;">Höhe: <strong>${escapeHtml(heightText)}</strong></span>`
        ].join('<span style="color:#cbd5e1;">•</span>');
    }

    function escapeHtml(value) {
        return String(value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function updateToggleButtonState() {
        if (!toggleButtonEl) return;
        toggleButtonEl.setAttribute("aria-pressed", String(spanGapsEnabled));
        toggleButtonEl.textContent = spanGapsEnabled
            ? "Lücken verbinden: AN (spanGaps)"
            : "Lücken verbinden: AUS";
    }

    function ensureChartToolbar() {
        if (headerBarEl || !canvasEl || !canvasEl.parentElement) return;

        const bar = document.createElement("div");
        bar.className = "chart-header-bar";
        bar.style.display = "flex";
        bar.style.flexWrap = "wrap";
        bar.style.justifyContent = "space-between";
        bar.style.alignItems = "center";
        bar.style.gap = "10px";
        bar.style.padding = "8px 12px";
        bar.style.marginBottom = "8px";
        bar.style.background = "#f8fafc";
        bar.style.border = "1px solid #e2e8f0";
        bar.style.borderRadius = "6px";
        bar.style.fontSize = "13px";

        const infoBox = document.createElement("div");
        infoBox.className = "station-info-bar";
        infoBox.style.display = "flex";
        infoBox.style.flexWrap = "wrap";
        infoBox.style.alignItems = "center";
        infoBox.style.gap = "8px";

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "span-gaps-toggle";
        btn.style.padding = "4px 10px";
        btn.style.fontSize = "12px";
        btn.style.cursor = "pointer";
        btn.style.borderRadius = "4px";
        btn.style.border = "1px solid #cbd5e1";
        btn.style.background = "#ffffff";
        btn.style.color = "#0f172a";

        btn.addEventListener("click", () => {
            setSpanGaps(!spanGapsEnabled);
        });

        headerBarEl = bar;
        stationInfoEl = infoBox;
        toggleButtonEl = btn;

        renderStationInfoBar();
        updateToggleButtonState();

        bar.appendChild(infoBox);
        bar.appendChild(btn);
        canvasEl.parentElement.insertBefore(bar, canvasEl);
    }

    function ensureNoDataNotice() {
        if (noDataNoticeEl || !canvasEl || !canvasEl.parentElement) return;

        ensureChartToolbar();

        const box = document.createElement("div");
        box.className = "chart-no-data-notice";
        box.setAttribute("role", "status");
        box.setAttribute("aria-live", "polite");
        box.style.display = "none";
        box.style.padding = "28px 16px";
        box.style.marginTop = "4px";
        box.style.textAlign = "center";
        box.style.border = "1px dashed #cbd5e1";
        box.style.borderRadius = "6px";
        box.style.background = "#f8fafc";
        box.style.color = "#475569";
        box.style.fontSize = "14px";

        noDataNoticeEl = box;
        canvasEl.parentElement.insertBefore(box, canvasEl);
    }

    function hideNoDataNotice() {
        if (noDataNoticeEl) {
            noDataNoticeEl.style.display = "none";
        }
        if (canvasEl) {
            canvasEl.style.display = "";
        }
    }

    // Löscht den Chart und zeigt den Hinweis nur an, wenn die Station keine CSV-Daten hat
    function showNoData(stationProps = null, message = null) {
        if (chart) {
            chart.destroy();
            chart = null;
        }
        lastSeries = null;

        if (stationProps) {
            currentStationInfo = extractStationDetails(
                stationProps,
                stationProps?.StationsID ?? stationProps?.stations_id ?? ""
            );
        }

        ensureNoDataNotice();
        renderStationInfoBar();
        updateToggleButtonState();

        if (canvasEl) {
            canvasEl.style.display = "none";
        }

        if (noDataNoticeEl) {
            const label = currentStationInfo?.name
                ? `${currentStationInfo.name} (${currentStationInfo.id})`
                : "Diese Station";
            noDataNoticeEl.textContent =
                message ||
                `Keine Messdaten verfügbar – für ${label} sind keine CSV-Daten vorhanden.`;
            noDataNoticeEl.style.display = "block";
        }
    }

    function clearChart(stationProps = null, message = null) {
        showNoData(stationProps, message);
    }

    function buildChart() {
        if (!ctx || typeof Chart === "undefined" || !lastSeries) return;

        ensureChartToolbar();
        ensureNoDataNotice();
        hideNoDataNotice();
        renderStationInfoBar();
        updateToggleButtonState();

        const { years, degrees, rainfall } = lastSeries;

        const config = {
            type: "bar",
            data: {
                labels: years,
                datasets: [
                    {
                        type: "line",
                        label: "Temperatur",
                        unit: "°C",
                        borderColor: "red",
                        backgroundColor: "red",
                        data: degrees,
                        spanGaps: spanGapsEnabled,
                        yAxisID: "y"
                    },
                    {
                        type: "bar",
                        label: "Niederschlag",
                        unit: "mm",
                        backgroundColor: "blue",
                        data: rainfall,
                        yAxisID: "y1"
                    }
                ]
            },
            options: {
                responsive: true,
                interaction: {
                    mode: "index",
                    intersect: false
                },
                plugins: {
                    tooltip: {
                        callbacks: {
                            label(context) {
                                const datasetLabel = context.dataset.label || "";
                                const unit =
                                    context.dataset.unit ||
                                    (context.dataset.yAxisID === "y1" ? "mm" : "°C");
                                const rawValue = context.parsed?.y;
                                const formatted = formatValueWithUnit(rawValue, unit, 1);
                                return `${datasetLabel}: ${formatted}`;
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        title: {
                            display: true,
                            text: "Jahr"
                        }
                    },
                    y: {
                        position: "left",
                        title: {
                            display: true,
                            text: "Temperatur (°C)"
                        },
                        ticks: {
                            callback(value) {
                                return `${value} °C`;
                            }
                        }
                    },
                    y1: {
                        position: "right",
                        grid: { drawOnChartArea: false },
                        title: {
                            display: true,
                            text: "Niederschlag (mm)"
                        },
                        ticks: {
                            callback(value) {
                                return `${value} mm`;
                            }
                        }
                    }
                }
            }
        };

        if (chart) {
            chart.destroy();
        }
        chart = new Chart(ctx, config);
    }

    function renderChart(allText, stationProps = null) {
        if (!ctx || typeof Chart === "undefined" || typeof allText !== "string") {
            return;
        }

        const rows = allText
            .trim()
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean)
            .map((line) => line.split(";").map((cell) => cell.trim()));

        if (rows.length === 0) {
            return;
        }

        const dataRows = looksLikeHeader(rows[0]) ? rows.slice(1) : rows;

        const years = [];
        const degrees = [];
        const rainfall = [];
        let csvStationId = "";

        for (let i = 0; i < dataRows.length; i += 1) {
            const data = dataRows[i];
            if (!Array.isArray(data) || data.length < 4) continue;

            if (!csvStationId && data[0]) {
                csvStationId = String(data[0]).trim();
            }

            const yearLabel = String(data[1] ?? "").trim();
            if (!yearLabel) continue;

            years.push(yearLabel);
            degrees.push(parseMissingOrNumber(data[2]));
            rainfall.push(parseMissingOrNumber(data[3]));
        }

        const resolvedProps =
            stationProps ||
            findStationInGeoJson(csvStationId) ||
            (currentStationInfo && normalizeStationId(currentStationInfo.id) === normalizeStationId(csvStationId)
                ? currentStationInfo
                : null);

        currentStationInfo = extractStationDetails(resolvedProps, csvStationId);

        if (years.length === 0) {
            return;
        }

        lastSeries = { years, degrees, rainfall };
        buildChart();
    }

    function setStationInfo(props) {
        currentStationInfo = extractStationDetails(props, props?.StationsID ?? props?.stations_id ?? "");
        ensureChartToolbar();
        renderStationInfoBar();
    }

    function setSpanGaps(enabled) {
        spanGapsEnabled = Boolean(enabled);
        updateToggleButtonState();
        if (lastSeries) {
            buildChart();
        }
    }

    window.renderChart = renderChart;
    window.setStationInfo = setStationInfo;
    window.setChartSpanGaps = setSpanGaps;
    window.showNoData = showNoData;
    window.clearChart = clearChart;
})();