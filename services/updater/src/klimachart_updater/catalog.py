"""Erzeugt den Datenkatalog und die Zeitreise, die Einstiegsdateien der Webanwendung."""

import json
from collections.abc import Iterable, Mapping
from datetime import UTC, datetime

from .climate import BASELINE, FIRST_YEAR, Climate
from .stations import Station

SCHEMA_VERSION = 3


def _number(value: float | None) -> float | int | None:
    return int(value) if value is not None and value.is_integer() else value


def _period(file: str | None) -> tuple[int, int] | None:
    """Messzeitraum aus einem Namen wie ``produkt_klima_jahr_19470101_20251231_01694.csv``."""
    if file is None:
        return None
    first, last = file.split("_")[-3:-1]
    return int(first[:4]), int(last[:4])


def _dumps(content: object) -> str:
    return json.dumps(content, ensure_ascii=False, separators=(",", ":"))


def latest_files(files: Iterable[str]) -> dict[str, str]:
    """Messdatei je Station; bei mehreren Messzeiträumen gilt der jüngste."""
    file_by_station: dict[str, str] = {}
    for name in files:
        station_id = name.removesuffix(".csv").rsplit("_", 1)[-1]
        # Die Namen sortieren nach Datum
        file_by_station[station_id] = max(name, file_by_station.get(station_id, ""))
    return file_by_station


def build_history(file_by_station: Mapping[str, str], climate: Climate) -> str:
    """Abweichungen je Station und Jahr in Zehntelgrad, ab dem ersten Jahr mit Messwert."""
    stations = {}
    for station_id, file in sorted(file_by_station.items()):
        anomalies = {
            year: value
            for year, value in climate.history.get(file, {}).items()
            if year >= FIRST_YEAR
        }
        if not anomalies:
            continue
        first, last = min(anomalies), max(anomalies)
        stations[station_id] = [
            first,
            [
                round(anomalies[year] * 10) if year in anomalies else None
                for year in range(first, last + 1)
            ],
        ]
    return _dumps({"version": SCHEMA_VERSION, "stations": stations})


def build_catalog(
    stations: Iterable[Station], file_by_station: Mapping[str, str], climate: Climate, now: datetime
) -> str:
    return _dumps(
        {
            "version": SCHEMA_VERSION,
            "generatedAt": now.astimezone(UTC).isoformat(timespec="seconds"),
            "climate": {
                "baseline": [BASELINE.start, BASELINE.stop - 1],
                "stations": climate.stations,
                "anomalies": [[year, value] for year, value in climate.anomalies.items()],
            },
            "stations": [
                {
                    "id": station.id,
                    "name": station.name,
                    "state": station.state,
                    "elevation": _number(station.elevation),
                    "lat": station.latitude,
                    "lon": station.longitude,
                    "file": file_by_station.get(station.id),
                    "period": _period(file_by_station.get(station.id)),
                    "warming": climate.warming.get(file_by_station.get(station.id, "")),
                }
                for station in stations
            ],
        }
    )
