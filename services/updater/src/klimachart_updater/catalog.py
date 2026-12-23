"""Erzeugt den Datenkatalog, die einzige Einstiegsdatei der Webanwendung."""

import json
from collections.abc import Iterable
from datetime import UTC, datetime

from .climate import BASELINE, Climate
from .stations import Station

SCHEMA_VERSION = 2


def _number(value: float | None) -> float | int | None:
    return int(value) if value is not None and value.is_integer() else value


def _period(file: str | None) -> tuple[int, int] | None:
    """Messzeitraum aus einem Namen wie ``produkt_klima_jahr_19470101_20251231_01694.csv``."""
    if file is None:
        return None
    first, last = file.split("_")[-3:-1]
    return int(first[:4]), int(last[:4])


def build_catalog(
    stations: Iterable[Station], files: Iterable[str], climate: Climate, now: datetime
) -> str:
    file_by_station: dict[str, str] = {}
    for name in files:
        station_id = name.removesuffix(".csv").rsplit("_", 1)[-1]
        # Bei mehreren Messzeiträumen gilt der jüngste; die Namen sortieren nach Datum
        file_by_station[station_id] = max(name, file_by_station.get(station_id, ""))

    return json.dumps(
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
                    "comparable": file_by_station.get(station.id) in climate.comparable,
                }
                for station in stations
            ],
        },
        ensure_ascii=False,
        separators=(",", ":"),
    )
