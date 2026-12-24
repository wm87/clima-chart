import json
from pathlib import Path
from typing import Any

import pytest

from klimachart_updater import storage
from klimachart_updater.config import Settings
from klimachart_updater.dwd import STATION_LIST_NAME
from klimachart_updater.update import UpdateError, UpdateResult, run_update

from .conftest import FakeSource, product_name

AACH = product_name("00001", 1931, 1933) + ".csv"
AACHEN = product_name("00003", 1950, 1951) + ".csv"


def catalog(settings: Settings) -> dict[str, Any]:
    content: dict[str, Any] = json.loads(
        (settings.data_dir / "catalog.json").read_text(encoding="utf-8")
    )
    return content


def files(settings: Settings) -> set[str]:
    return {path.name for path in (settings.data_dir / "measurements").iterdir()}


def snapshot(root: Path) -> dict[str, bytes]:
    return {str(p.relative_to(root)): p.read_bytes() for p in root.rglob("*") if p.is_file()}


def test_first_run_publishes_catalog_and_measurements(
    settings: Settings, source: FakeSource
) -> None:
    assert run_update(settings, source) == UpdateResult(
        stations=3, files=2, downloaded=2, removed=0
    )
    assert files(settings) == {AACH, AACHEN}
    content = (settings.data_dir / "measurements" / AACH).read_bytes()
    assert content.startswith(b"00001;1931;8.5;700.1\r\n")

    stations = {station["id"]: station for station in catalog(settings)["stations"]}
    assert stations["00001"] == {
        "id": "00001",
        "name": "Aach",
        "state": "Hessen",
        "elevation": 478,
        "lat": 47.8413,
        "lon": 8.8493,
        "file": AACH,
        "period": [1931, 1933],
        "warming": None,
    }
    assert stations["00044"]["name"] == "Großenkneten"
    assert stations["00044"]["file"] is None
    assert stations["00044"]["period"] is None
    assert catalog(settings)["climate"] == {
        "baseline": [1961, 1990],
        "stations": 0,
        "anomalies": [],
    }
    history = json.loads((settings.data_dir / "history.json").read_text(encoding="utf-8"))
    assert history == {"version": catalog(settings)["version"], "stations": {}}


def test_unchanged_archives_are_not_downloaded_again(
    settings: Settings, source: FakeSource
) -> None:
    run_update(settings, source)
    source.fetched.clear()
    assert run_update(settings, source).downloaded == 0
    assert source.fetched == [STATION_LIST_NAME]


def test_new_archive_version_replaces_file_and_removes_obsolete_one(
    settings: Settings, source: FakeSource
) -> None:
    old = source.add("00044", 2000, 2001)
    run_update(settings, source)
    (settings.data_dir / "measurements" / "eigene-notiz.txt").write_text("bleibt", encoding="utf-8")
    del source.archives[old]
    source.add("00044", 2000, 2002)
    source.add("00001", 1931, 1933, signature="v2", rain="1.0")

    result = run_update(settings, source)

    assert (result.downloaded, result.removed) == (2, 1)
    new = product_name("00044", 2000, 2002) + ".csv"
    assert files(settings) == {AACH, AACHEN, new, "eigene-notiz.txt"}
    assert ";1.0\r\n" in (settings.data_dir / "measurements" / AACH).read_bytes().decode()


def test_deleted_measurement_is_restored(settings: Settings, source: FakeSource) -> None:
    run_update(settings, source)
    (settings.data_dir / "measurements" / AACH).unlink()
    assert run_update(settings, source).downloaded == 1
    assert files(settings) == {AACH, AACHEN}


def test_latest_period_wins_for_stations_with_several_archives(
    settings: Settings, source: FakeSource
) -> None:
    source.add("00001", 1990, 1995)
    run_update(settings, source)
    assert catalog(settings)["stations"][0]["file"] == product_name("00001", 1990, 1995) + ".csv"


@pytest.mark.parametrize("problem", ["download", "stations", "corrupt"])
def test_failed_update_leaves_published_data_untouched(
    settings: Settings, source: FakeSource, problem: str
) -> None:
    run_update(settings, source)
    before = snapshot(settings.data_dir)
    changed = source.add("00001", 1931, 1933, signature="v2", rain="1.0")
    if problem == "download":
        source.failing.add(changed)
    elif problem == "stations":
        source.stations = "unbekanntes Format"
    else:
        source.archives[changed] = ("v2", b"kein zip")

    with pytest.raises(UpdateError):
        run_update(settings, source)
    assert snapshot(settings.data_dir) == before


def test_catalog_never_references_missing_files(
    settings: Settings, source: FakeSource, monkeypatch: pytest.MonkeyPatch
) -> None:
    run_update(settings, source)
    del source.archives[next(iter(source.archives))]
    source.add("00001", 1931, 1940)
    original = storage.write_atomic

    def checked(target: Path, content: str) -> None:
        original(target, content)
        for station in catalog(settings)["stations"]:
            assert station["file"] is None or station["file"] in files(settings)

    monkeypatch.setattr("klimachart_updater.update.write_atomic", checked)
    run_update(settings, source)
    assert catalog(settings)["stations"][0]["file"] == product_name("00001", 1931, 1940) + ".csv"


def test_interrupted_update_is_completed_by_next_run(
    settings: Settings, source: FakeSource, monkeypatch: pytest.MonkeyPatch
) -> None:
    run_update(settings, source)
    source.add("00001", 1931, 1933, signature="v2", rain="1.0")
    original = storage.write_atomic

    def fail_on_catalog(target: Path, content: str) -> None:
        if target.name == "catalog.json":
            raise OSError("Datenträger voll")
        original(target, content)

    with monkeypatch.context() as patch:
        patch.setattr("klimachart_updater.update.write_atomic", fail_on_catalog)
        with pytest.raises(OSError, match="Datenträger voll"):
            run_update(settings, source)
    assert run_update(settings, source).downloaded == 1
