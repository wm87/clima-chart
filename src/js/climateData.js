const MISSING_VALUES = new Set(["", "k.a.", "na", "nan", "null"]);

export function normalizeStationId(rawId) {
  if (rawId === null || rawId === undefined) return "";
  const digitsOnly = String(rawId).trim().replace(/\D+/g, "");
  return digitsOnly ? digitsOnly.padStart(5, "0") : "";
}

export function stationIdFromFilename(filename) {
  if (typeof filename !== "string") {
    return "";
  }

  const cleanFilename = filename.trim();
  if (!cleanFilename.toLowerCase().endsWith(".csv")) return "";

  const parts = cleanFilename.slice(0, -4).split("_");
  return normalizeStationId(parts.at(-1));
}

export function parseMissingOrNumber(rawValue) {
  if (rawValue === null || rawValue === undefined) return null;

  const cleaned = String(rawValue).trim();
  if (MISSING_VALUES.has(cleaned.toLowerCase())) return null;

  const number = Number(cleaned.replace(",", "."));
  return Number.isFinite(number) && number > -999 ? number : null;
}

function isHeader(row) {
  const firstTwo = `${row[0] ?? ""} ${row[1] ?? ""}`.toLowerCase();
  return (
    firstTwo.includes("stations_id") ||
    firstTwo.includes("stationsid") ||
    firstTwo.includes("jahr") ||
    firstTwo.includes("year") ||
    firstTwo.includes("datum") ||
    firstTwo.includes("date") ||
    !/^\d{4}$/.test(String(row[1] ?? "").trim())
  );
}

export function parseStationCsv(csvText) {
  if (typeof csvText !== "string") {
    throw new TypeError("Station data must be provided as CSV text.");
  }

  const rows = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.split(";").map((cell) => cell.trim()));

  if (rows.length === 0) {
    return { stationId: "", years: [], temperatures: [], precipitation: [] };
  }

  const dataRows = isHeader(rows[0]) ? rows.slice(1) : rows;
  const series = {
    stationId: "",
    years: [],
    temperatures: [],
    precipitation: []
  };

  for (const row of dataRows) {
    if (row.length < 4 || !/^\d{4}$/.test(row[1] ?? "")) continue;

    const stationId = normalizeStationId(row[0]);
    if (!stationId) continue;

    if (!series.stationId) series.stationId = stationId;
    series.years.push(row[1]);
    series.temperatures.push(parseMissingOrNumber(row[2]));
    series.precipitation.push(parseMissingOrNumber(row[3]));
  }

  return series;
}
