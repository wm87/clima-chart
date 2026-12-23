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
    comparable: frozenset[str]
    """Messdateien, die Referenzperiode und jüngstes Jahrzehnt ausreichend abdecken."""


def read_temperatures(measurements: str) -> dict[int, float]:
    """Liest Jahr und Temperatur aus einer normalisierten Messdatei."""
    temperatures = {}
    for line in measurements.splitlines():
        _, year, temperature, _ = line.split(";")
        if temperature != MISSING:
            temperatures[int(year)] = float(temperature)
    return temperatures


def evaluate(files: Mapping[str, str], min_stations: int = MIN_STATIONS_PER_YEAR) -> Climate:
    by_year: dict[int, list[float]] = defaultdict(list)
    with_baseline = {}
    for name, content in files.items():
        temperatures = read_temperatures(content)
        baseline = [temperatures[year] for year in BASELINE if year in temperatures]
        if len(baseline) < MIN_BASELINE_YEARS:
            continue
        with_baseline[name] = temperatures
        reference = fmean(baseline)
        for year, temperature in temperatures.items():
            by_year[year].append(temperature - reference)
    anomalies = {
        year: round(fmean(values), 2)
        for year, values in sorted(by_year.items())
        if year >= FIRST_YEAR and len(values) >= min_stations
    }
    last_year = max(by_year, default=0)
    recent = range(last_year - RECENT_YEARS + 1, last_year + 1)
    comparable = frozenset(
        name
        for name, temperatures in with_baseline.items()
        if sum(year in temperatures for year in recent) >= MIN_RECENT_YEARS
    )
    return Climate(len(with_baseline), anomalies, comparable)
