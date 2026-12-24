import json

from klimachart_updater.catalog import build_history
from klimachart_updater.climate import Climate, evaluate, read_temperatures


def series(values: dict[int, str]) -> str:
    return "".join(f"1;{year};{value};700\r\n" for year, value in values.items())


def constant(level: float, years: range, changes: dict[int, float] | None = None) -> str:
    return series({y: str(level + (changes or {}).get(y, 0.0)) for y in years})


def national_anomalies(files: list[str], min_stations: int) -> Climate:
    named = {str(number): content for number, content in enumerate(files)}
    return evaluate(named, min_stations=min_stations)


def test_warming_needs_baseline_and_last_decade() -> None:
    files = {
        "lang": constant(8.0, range(1951, 2021), dict.fromkeys(range(2011, 2021), 1.5)),
        "geschlossen": constant(8.0, range(1951, 2001)),
        "neu": constant(8.0, range(1995, 2021)),
    }
    assert evaluate(files).warming == {"lang": 1.5}


def test_warming_uses_the_last_decade_of_the_station_itself() -> None:
    files = {
        "aktuell": constant(8.0, range(1951, 2021)),
        "beendet": constant(8.0, range(1951, 2019), {2009: 1.0}),
    }
    assert evaluate(files).warming == {"aktuell": 0, "beendet": 0.1}


def test_history_lists_tenths_of_a_degree_with_gaps() -> None:
    years = {year: "8.0" for year in range(1880, 1991) if year != 1882} | {1883: "9.26"}
    climate = evaluate({"alt": series(years), "kurz": constant(8.0, range(1980, 1991))})
    history = json.loads(build_history({"00001": "alt", "00002": "kurz"}, climate))
    assert list(history["stations"]) == ["00001"]
    first, values = history["stations"]["00001"]
    assert first == 1881
    assert values[:4] == [0, None, 13, 0]
    assert len(values) == 110


def test_missing_temperatures_are_ignored() -> None:
    assert read_temperatures(series({1990: "8.5", 1991: "k.A."})) == {1990: 8.5}


def test_stations_are_compared_with_their_own_baseline() -> None:
    valley = constant(10.0, range(1951, 2001), {2000: 2.0})
    summit = constant(-4.0, range(1951, 2001), {2000: 1.0})
    climate = national_anomalies([valley, summit], min_stations=2)
    assert climate.stations == 2
    assert climate.anomalies[1955] == 0
    assert climate.anomalies[2000] == 1.5


def test_opening_a_warm_station_does_not_change_the_mean() -> None:
    cold = constant(2.0, range(1951, 2001))
    warm = constant(12.0, range(1961, 2001))
    assert set(national_anomalies([cold, warm], min_stations=1).anomalies.values()) == {0}


def test_stations_without_sufficient_baseline_and_sparse_years_are_left_out() -> None:
    complete = constant(8.0, range(1875, 2001))
    recent = constant(11.0, range(1970, 2001))
    climate = national_anomalies([complete, recent], min_stations=1)
    assert climate.stations == 1
    assert min(climate.anomalies) == 1881
    assert national_anomalies([complete], min_stations=2).anomalies == {}
