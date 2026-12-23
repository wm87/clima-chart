export interface YearRecord {
  year: number;
  temperature: number | null;
  precipitation: number | null;
}

const MISSING_VALUES = new Set(["", "k.a.", "na", "nan", "null"]);
const DWD_MISSING = -999;

export function parseValue(raw: string | undefined): number | null {
  const cleaned = (raw ?? "").trim();
  if (MISSING_VALUES.has(cleaned.toLowerCase())) return null;
  const value = Number(cleaned.replace(",", "."));
  return Number.isFinite(value) && value > DWD_MISSING ? value : null;
}

/** Liest `Station;Jahr;Temperatur;Niederschlag`; Kopf- und Fehlzeilen werden übersprungen. */
export function parseSeries(csv: string): YearRecord[] {
  const records = new Map<number, YearRecord>();
  for (const line of csv.split(/\r?\n/)) {
    const [, year = "", temperature, precipitation] = line.split(";");
    if (precipitation === undefined || !/^\d{4}$/.test(year.trim())) continue;
    records.set(Number(year), {
      year: Number(year),
      temperature: parseValue(temperature),
      precipitation: parseValue(precipitation),
    });
  }
  return [...records.values()].sort((a, b) => a.year - b.year);
}

/** Ergänzt fehlende Jahre als Lücken, damit die Zeitachse gleichmäßig verläuft. */
export function fillMissingYears(records: readonly YearRecord[]): YearRecord[] {
  const first = records[0];
  const last = records.at(-1);
  if (!first || !last) return [];
  const byYear = new Map(records.map((record) => [record.year, record]));
  return Array.from({ length: last.year - first.year + 1 }, (_, offset) => {
    const year = first.year + offset;
    return byYear.get(year) ?? { year, temperature: null, precipitation: null };
  });
}

/** Tabelle für den Download, mit Kopfzeile und deutschem Dezimalkomma. */
export function toCsv(records: readonly YearRecord[]): string {
  const cell = (value: number | null) => (value === null ? "" : String(value).replace(".", ","));
  const rows = records.map(({ year, temperature, precipitation }) =>
    [year, cell(temperature), cell(precipitation)].join(";"),
  );
  return ["Jahr;Temperatur in °C;Niederschlag in mm", ...rows, ""].join("\r\n");
}
