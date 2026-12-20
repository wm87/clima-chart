import re
from pathlib import Path
import os

INPUT_FILE = Path(os.environ.get("STATIONS_INPUT", "/data/stations/stationen.txt"))
OUTPUT_FILE = Path(os.environ.get("STATIONS_OUTPUT", "/data/stations/ConvKlimaStat.txt"))


def main() -> None:
    if not INPUT_FILE.exists():
        print(f"WARNUNG: Eingabedatei nicht gefunden: {INPUT_FILE}")
        return

    OUTPUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    written_count = 0

    with INPUT_FILE.open("r", encoding="utf-8", errors="replace") as infile, \
         OUTPUT_FILE.open("w", encoding="utf-8", newline="\n") as outfile:

        for idx, line in enumerate(infile):
            # Kopfzeile und Trennlinie (------) überspringen
            stripped = line.strip()
            if not stripped or stripped.startswith("-") or stripped.upper().startswith("STATIONS_ID"):
                continue

            # Spaltenbereich für Stations-ID, von_datum, bis_datum, Stationshoehe, geoBreite, geoLaenge
            geo_part = re.sub(r"\s+", " ", line[0:60]).strip()
            geo_cols = geo_part.split(" ")

            # Mindestens 6 Felder erforderlich: ID, von_datum, bis_datum, hoehe, lat, lon
            if len(geo_cols) < 6:
                print(f"WARNUNG: Zeile {idx + 1} übersprungen (zu wenige Geo-Spalten): {stripped!r}")
                continue

            station_id = geo_cols[0].strip()
            # Falls Stations-IDs 5-stellig mit führender Null benötigt werden, ggf. zfill(5) nutzen:
            # station_id = station_id.zfill(5)

            hoehe = geo_cols[3].strip()
            lat = geo_cols[4].strip()
            lon = geo_cols[5].strip()

            ort = re.sub(r"\s+", " ", line[61:102]).strip()
            bula = re.sub(r"\s+", " ", line[102:143]).strip()

            # Plausibilitätsprüfung für Koordinaten
            try:
                latitude = float(lat)
                longitude = float(lon)
            except ValueError:
                print(f"WARNUNG: Ungültige Koordinaten in Zeile {idx + 1} für Station {station_id}")
                continue
            if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
                print(f"WARNUNG: Unplausible Koordinaten in Zeile {idx + 1} für Station {station_id}")
                continue

            new_line = ";".join([station_id, hoehe, lat, lon, ort, bula])
            outfile.write(new_line + "\n")
            written_count += 1

    print(f"Geschrieben: {OUTPUT_FILE} ({written_count} Stationen)")


if __name__ == "__main__":
    main()