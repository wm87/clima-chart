"""Liest die Stationsbeschreibung des DWD (Textdatei mit festen Spaltenbreiten)."""

import logging
from dataclasses import dataclass

# Zeichenpositionen laut Kopfzeile der Beschreibungsdatei
_NUMERIC_COLUMNS = slice(0, 60)
_NAME_COLUMN = slice(61, 102)
_STATE_COLUMN = slice(102, 143)
_MISSING = -999

log = logging.getLogger(__name__)


@dataclass(frozen=True, slots=True)
class Station:
    id: str
    name: str
    state: str
    elevation: float | None
    latitude: float
    longitude: float


def _collapse(text: str) -> str:
    return " ".join(text.split())


def _parse_line(line: str) -> Station:
    columns = line[_NUMERIC_COLUMNS].split()
    if len(columns) < 6:
        raise ValueError("zu wenige Spalten")
    elevation = float(columns[3])
    latitude, longitude = float(columns[4]), float(columns[5])
    if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
        raise ValueError("unplausible Koordinaten")
    return Station(
        id=columns[0].zfill(5),
        name=_collapse(line[_NAME_COLUMN]),
        state=_collapse(line[_STATE_COLUMN]),
        elevation=None if elevation <= _MISSING else elevation,
        latitude=latitude,
        longitude=longitude,
    )


def parse_stations(text: str) -> list[Station]:
    stations = []
    for number, line in enumerate(text.splitlines(), start=1):
        if not line.strip() or line.startswith(("Stations_id", "-")):
            continue
        try:
            stations.append(_parse_line(line))
        except ValueError as exc:
            log.warning("Stationsliste, Zeile %d übersprungen: %s", number, exc)
    return stations
