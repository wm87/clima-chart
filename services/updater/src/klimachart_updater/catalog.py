"""Erzeugt den Datenkatalog, die einzige Einstiegsdatei der Webanwendung."""

import json
from collections.abc import Iterable
from datetime import UTC, datetime

from .stations import Station

SCHEMA_VERSION = 1


def _number(value: float | None) -> float | int | None:
    return int(value) if value is not None and value.is_integer() else value


def build_catalog(stations: Iterable[Station], files: Iterable[str], now: datetime) -> str:
    file_by_station: dict[str, str] = {}
    for name in files:
        station_id = name.removesuffix(".csv").rsplit("_", 1)[-1]
        # Bei mehreren Messzeiträumen gilt der jüngste; die Namen sortieren nach Datum
        file_by_station[station_id] = max(name, file_by_station.get(station_id, ""))

    return json.dumps(
        {
            "version": SCHEMA_VERSION,
            "generatedAt": now.astimezone(UTC).isoformat(timespec="seconds"),
            "stations": [
                {
                    "id": station.id,
                    "name": station.name,
                    "state": station.state,
                    "elevation": _number(station.elevation),
                    "lat": station.latitude,
                    "lon": station.longitude,
                    "file": file_by_station.get(station.id),
                }
                for station in stations
            ],
        },
        ensure_ascii=False,
        separators=(",", ":"),
    )
