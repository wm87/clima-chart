import csv
import json
import re
from pathlib import Path
import os

INPUT_FILE = Path(os.environ.get("STATIONS_OUTPUT", "/data/stations/ConvKlimaStat.txt"))
OUTPUT_DIR = Path(os.environ.get("WEB_JS_DIR", "/public/js"))


def clean_text(value: str) -> str:
    return re.sub(r"\s+", " ", (value or "")).strip()


def clean_id_or_num(value: str) -> str:
    return re.sub(r"\s+", "", value or "")


def main() -> None:
    if not INPUT_FILE.exists():
        print(f"WARNUNG: Eingabedatei nicht gefunden: {INPUT_FILE}")
        return

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    features = []

    with INPUT_FILE.open("r", encoding="utf-8", newline="") as infile:
        reader = csv.reader(infile, delimiter=";")

        for line_num, row in enumerate(reader, start=1):
            if not row or len(row) < 6:
                print(f"WARNUNG: Zeile {line_num} übersprungen (zu wenige Spalten): {row}")
                continue

            station_id = clean_id_or_num(row[0])
            hoehe = clean_id_or_num(row[1])
            lat_str = re.sub(r"[^0-9.\-]", "", row[2] or "")
            lon_str = re.sub(r"[^0-9.\-]", "", row[3] or "")
            ort = clean_text(row[4])
            stationsname = clean_text(row[5])

            if not station_id:
                print(f"WARNUNG: Zeile {line_num} ohne StationsID übersprungen.")
                continue

            try:
                lat = float(lat_str)
                lon = float(lon_str)
            except ValueError as exc:
                print(f"WARNUNG: Ungültige Koordinaten in Zeile {line_num} ({station_id}): {exc}")
                continue
            if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                print(f"WARNUNG: Unplausible Koordinaten in Zeile {line_num} ({station_id})")
                continue

            feature = {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [lon, lat]},
                "properties": {
                    "StationsID": station_id,
                    "Hoehe": hoehe,
                    "Ort": ort,
                    "Stationsname": stationsname,
                },
            }
            features.append(feature)

    feature_collection = {"type": "FeatureCollection", "features": features}

    js_file = OUTPUT_DIR / "ConvKlimaStat.js"
    geojson_file = OUTPUT_DIR / "ConvKlimaStat.geojson"

    with js_file.open("w", encoding="utf-8") as f_js:
        f_js.write("var stationen = ")
        json.dump(feature_collection, f_js, ensure_ascii=False)
        f_js.write(";\n")

    with geojson_file.open("w", encoding="utf-8") as f_geojson:
        json.dump(feature_collection, f_geojson, ensure_ascii=False)
        f_geojson.write("\n")

    print(f"Erfolgreich erstellt: {js_file} und {geojson_file} ({len(features)} Stationen)")


if __name__ == "__main__":
    main()