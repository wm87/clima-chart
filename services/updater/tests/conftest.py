import io
import zipfile
from pathlib import Path

import pytest

from klimachart_updater.config import Settings
from klimachart_updater.dwd import STATION_LIST_NAME, Archive, DwdError

STATION_HEADER = (
    "Stations_id von_datum bis_datum Stationshoehe geoBreite geoLaenge Stationsname Bundesland\n"
    "----------- --------- --------- ------------- --------- --------- ------------ ----------\n"
)


def station_line(
    station_id: str,
    name: str,
    *,
    state: str = "Hessen",
    elevation: str = "478",
    lat: str = "47.8413",
    lon: str = "8.8493",
) -> str:
    numbers = f"{station_id} 19310101 19851231 {elevation:>14} {lat:>11} {lon:>9}"
    assert len(numbers) == 60
    return f"{numbers} {name:<40} {state:<40} Frei\n"


def product_row(station_id: str, year: int, temperature: str = "8.5", rain: str = "700.1") -> str:
    columns = [station_id, f"{year}0101", f"{year}1231", "5", "-999", temperature]
    columns += ["-999"] * 8 + [rain, "eor"]
    return ";".join(columns)


def product_name(station_id: str, first: int, last: int) -> str:
    return f"produkt_klima_jahr_{first}0101_{last}1231_{station_id}"


class FakeSource:
    """Ersetzt den DWD-Server durch Archive im Speicher."""

    def __init__(self) -> None:
        self.stations = STATION_HEADER
        self.archives: dict[str, tuple[str, bytes]] = {}
        self.fetched: list[str] = []
        self.failing: set[str] = set()

    def add(
        self, station_id: str, first: int, last: int, *, signature: str = "v1", rain: str = "700.1"
    ) -> str:
        rows = "\n".join(
            product_row(station_id, year, rain=rain) for year in range(first, last + 1)
        )
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, "w") as archive:
            archive.writestr("Metadaten_Geographie.txt", "unwichtig")
            archive.writestr(product_name(station_id, first, last) + ".txt", "KOPF\n" + rows)
        name = f"jahreswerte_KL_{station_id}_{first}0101_{last}1231_hist.zip"
        self.archives[name] = (signature, buffer.getvalue())
        return name

    def list_archives(self) -> list[Archive]:
        return [Archive(name, signature) for name, (signature, _) in self.archives.items()]

    def fetch(self, name: str) -> bytes:
        self.fetched.append(name)
        if name in self.failing:
            raise DwdError(f"{name} nicht ladbar")
        if name == STATION_LIST_NAME:
            return self.stations.encode("latin-1")
        return self.archives[name][1]


@pytest.fixture
def source() -> FakeSource:
    fake = FakeSource()
    fake.stations += station_line("00001", "Aach") + station_line("00003", "Aachen")
    fake.stations += station_line("00044", "Großenkneten")
    fake.add("00001", 1931, 1933)
    fake.add("00003", 1950, 1951)
    return fake


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    return Settings(data_dir=tmp_path / "data")
