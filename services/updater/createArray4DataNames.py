import csv
import json
import os
import re
from pathlib import Path

INPUT_DIR = Path(os.environ.get("MEASUREMENTS_INPUT", "/data/measurements"))
OUTPUT_FILE = Path(os.environ.get("DATA_NAMES_OUTPUT", "/public/js/array4DataNames.js"))


def clean_cell(value: str) -> str:
    return re.sub(r"[\r\n\t\s]+", "", value or "")


def normalize_missing(value: str) -> str:
    # DWD nutzt -999 bzw. -999.0 für fehlende Werte
    if value in ("-999", "-999.0", "-999.00", ""):
        return "k.A."
    return value


def process_csv(csv_path: Path) -> bool:
    """
    Liest eine DWD-Jahreswert-CSV ein und schreibt [StationsID, Jahr, Temp, Niederschlag].
    Gibt True zurück, wenn die Datei gültig verarbeitet wurde.
    """
    processed_rows = []

    with csv_path.open("r", encoding="latin-1", newline="") as infile:
        reader = csv.reader(infile, delimiter=";")

        for row in reader:
            # Leere Zeilen oder DWD-Ende-Marker ('eor') überspringen
            if not row or len(row) < 2:
                continue
            first_col = clean_cell(row[0])
            if not first_col or first_col.lower() == "eor":
                continue

            # Falls die Datei bereits im 4-Spalten-Format vorliegt (z. B. bei erneutem Lauf)
            if len(row) == 4 and re.fullmatch(r"\d{4}", clean_cell(row[1])):
                station = clean_cell(row[0])
                year = clean_cell(row[1])
                temp = normalize_missing(clean_cell(row[2]))
                rain = normalize_missing(clean_cell(row[3]))
                processed_rows.append([station, year, temp, rain])
                continue

            # Standard-DWD-Format: benötigt mindestens Spalte 14 (Index 14)
            if len(row) <= 14:
                continue

            station = first_col
            date_measure = clean_cell(row[1])
            year = date_measure[:4] if len(date_measure) >= 4 else ""
            temp = normalize_missing(clean_cell(row[5]))
            rain = normalize_missing(clean_cell(row[14]))

            # Kopfzeile überspringen, falls nicht numerisch
            if not year.isdigit():
                continue

            processed_rows.append([station, year, temp, rain])

    if not processed_rows:
        return False

    with csv_path.open("w", encoding="utf-8", newline="") as outfile:
        writer = csv.writer(
            outfile,
            delimiter=";",
            quotechar='"',
            quoting=csv.QUOTE_MINIMAL,
        )
        writer.writerows(processed_rows)

    return True


def main() -> None:
    OUTPUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    csv_files = sorted(INPUT_DIR.rglob("*.csv")) if INPUT_DIR.exists() else []
    data_names = []

    for csv_path in csv_files:
        print(f"Verarbeite: {csv_path}")
        try:
            if process_csv(csv_path):
                short_name = re.sub(r"\s+", " ", csv_path.name)
                data_names.append(short_name)
        except Exception as exc:
            print(f"WARNUNG: Fehler bei {csv_path}: {exc}")

    # Atomar bzw. sauber als gültiges JS schreiben (auch bei 0 Dateien)
    js_content = f"var array4DataNames = {json.dumps(data_names, ensure_ascii=False)};\n"
    OUTPUT_FILE.write_text(js_content, encoding="utf-8")
    print(f"Geschrieben: {OUTPUT_FILE} ({len(data_names)} Einträge)")


if __name__ == "__main__":
    main()