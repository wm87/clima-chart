"""Berechnet die mittlere Temperaturabweichung in Deutschland.

Stationen liegen unterschiedlich hoch und messen unterschiedlich lange. Ein
Mittel ihrer absoluten Werte würde sich deshalb schon durch neue oder
geschlossene Stationen ändern. Verglichen wird daher jede Station mit ihrem
eigenen Mittel der Referenzperiode, gemittelt werden nur die Abweichungen.
"""

from collections import defaultdict
from collections.abc import Mapping
from dataclasses import dataclass
from statistics import fmean

from .measurements import MISSING

BASELINE = range(1961, 1991)
MIN_BASELINE_YEARS = 24
FIRST_YEAR = 1881
MIN_STATIONS_PER_YEAR = 50
RECENT_YEARS = 10
MIN_RECENT_YEARS = 8


@dataclass(frozen=True, slots=True)
class Climate:
    stations: int
    anomalies: Mapping[int, float]
    history: Mapping[str, Mapping[int, float]]
    """Abweichung je Messdatei und Jahr, soweit die Referenzperiode ausreichend abgedeckt ist."""
    warming: Mapping[str, float]
    """Erwärmung je Messdatei, die zusätzlich das jüngste Jahrzehnt ausreichend abdeckt."""


def read_temperatures(measurements: str) -> dict[int, float]:
    """Liest Jahr und Temperatur aus einer normalisierten Messdatei."""
    temperatures = {}
    for line in measurements.splitlines():
        _, year, temperature, _ = line.split(";")
        if temperature != MISSING:
            temperatures[int(year)] = float(temperature)
    return temperatures


def _recent(anomalies: Mapping[int, float], last_year: int) -> list[float]:
    first_year = last_year - RECENT_YEARS + 1
    return [value for year, value in anomalies.items() if first_year <= year <= last_year]


def evaluate(files: Mapping[str, str], min_stations: int = MIN_STATIONS_PER_YEAR) -> Climate:
    by_year: dict[int, list[float]] = defaultdict(list)
    history: dict[str, dict[int, float]] = {}
    for name, content in files.items():
        temperatures = read_temperatures(content)
        baseline = [temperatures[year] for year in BASELINE if year in temperatures]
        if len(baseline) < MIN_BASELINE_YEARS:
            continue
        reference = fmean(baseline)
        history[name] = {year: value - reference for year, value in temperatures.items()}
        for year, anomaly in history[name].items():
            by_year[year].append(anomaly)
    anomalies = {
        year: round(fmean(values), 2)
        for year, values in sorted(by_year.items())
        if year >= FIRST_YEAR and len(values) >= min_stations
    }
    last_year = max(by_year, default=0)
    warming = {
        # Endet eine Messreihe etwas früher, zählt ihr eigenes letztes Jahrzehnt
        name: round(fmean(_recent(values, max(values))), 2)
        for name, values in history.items()
        if len(_recent(values, last_year)) >= MIN_RECENT_YEARS
    }
    return Climate(len(history), anomalies, history, warming)
