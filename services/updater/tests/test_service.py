import http.client
import json
import os
import sys
import threading
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

from klimachart_updater import __main__ as cli
from klimachart_updater.catalog import SCHEMA_VERSION
from klimachart_updater.config import Settings
from klimachart_updater.dwd import DwdClient, DwdError
from klimachart_updater.locking import AlreadyRunningError, single_instance
from klimachart_updater.scheduler import is_stale, next_run, serve
from klimachart_updater.storage import load_state, write_atomic


@pytest.mark.parametrize(
    ("now", "expected"),
    [
        ("2026-12-23T01:00", "2026-12-23T02:00"),  # Winterzeit: 03:00 Berlin = 02:00 UTC
        ("2026-12-23T02:00", "2026-12-24T02:00"),
        ("2026-03-28T12:00", "2026-03-29T01:00"),  # Beginn der Sommerzeit
        ("2026-10-24T12:00", "2026-10-25T02:00"),  # Ende der Sommerzeit
    ],
)
def test_next_run_follows_local_time(now: str, expected: str) -> None:
    result = next_run(datetime.fromisoformat(now).replace(tzinfo=UTC), 3, "Europe/Berlin")
    assert result == datetime.fromisoformat(expected).replace(tzinfo=UTC)


CURRENT_CATALOG = json.dumps({"version": SCHEMA_VERSION})


def test_catalog_is_stale_when_missing_or_old(tmp_path: Path) -> None:
    path = tmp_path / "catalog.json"
    now = datetime.now(UTC)
    assert is_stale(path, now)
    path.write_text(CURRENT_CATALOG, encoding="utf-8")
    assert not is_stale(path, now)
    assert is_stale(path, now + timedelta(hours=25))


@pytest.mark.parametrize("content", ["", "[]", "{}", '{"version": 1}'])
def test_catalog_from_other_versions_is_stale(tmp_path: Path, content: str) -> None:
    path = tmp_path / "catalog.json"
    path.write_text(content, encoding="utf-8")
    assert is_stale(path, datetime.now(UTC))


class RecordingStop(threading.Event):
    """Beendet den Dauerbetrieb nach einer festen Zahl von Wartephasen."""

    def __init__(self, rounds: int) -> None:
        super().__init__()
        self.rounds = rounds
        self.waits: list[float] = []

    def wait(self, timeout: float | None = None) -> bool:
        self.waits.append(timeout or 0)
        if len(self.waits) >= self.rounds:
            self.set()
        return self.is_set()


def test_service_retries_after_failure_and_returns_to_schedule(tmp_path: Path) -> None:
    results = iter([False, False, True])
    stop = RecordingStop(rounds=3)
    noon = datetime(2026, 12, 23, 11, tzinfo=UTC)
    serve(Settings(data_dir=tmp_path), lambda: next(results), stop, clock=lambda: noon)
    assert stop.waits == [60, 300, 15 * 3600]


def test_service_skips_initial_update_when_data_is_fresh(tmp_path: Path) -> None:
    (tmp_path / "catalog.json").write_text(CURRENT_CATALOG, encoding="utf-8")

    def unexpected() -> bool:
        raise AssertionError("kein Update erwartet")

    serve(Settings(data_dir=tmp_path), unexpected, RecordingStop(rounds=1))


class FlakyClient(DwdClient):
    def __init__(self, failures: int) -> None:
        super().__init__("https://example.test/pfad/", retry_delay=0)
        self.failures = failures
        self.calls = 0

    def _request(self, name: str) -> bytes:
        self.calls += 1
        if self.calls <= self.failures:
            raise http.client.RemoteDisconnected("weg")
        return name.encode()


def test_client_retries_temporary_failures() -> None:
    client = FlakyClient(failures=3)
    assert client.fetch("datei") == b"datei"
    assert client.calls == 4


def test_client_gives_up_after_repeated_failures() -> None:
    with pytest.raises(DwdError, match="datei nicht ladbar"):
        FlakyClient(failures=99).fetch("datei")


@pytest.mark.parametrize("content", ["", "[]", '{"version": 99}', '{"version": 1}'])
def test_unusable_state_is_ignored(tmp_path: Path, content: str) -> None:
    (tmp_path / ".state.json").write_text(content, encoding="utf-8")
    assert load_state(tmp_path) == {}


def test_write_retries_while_target_is_locked(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    original = os.replace
    attempts = 0

    def locked_once(source: Path, target: Path) -> None:
        nonlocal attempts
        attempts += 1
        if attempts == 1:
            raise PermissionError
        original(source, target)

    monkeypatch.setattr(os, "replace", locked_once)
    write_atomic(tmp_path / "datei", "inhalt")
    assert (tmp_path / "datei").read_text(encoding="utf-8") == "inhalt"


@pytest.mark.skipif(sys.platform == "win32", reason="flock gibt es nur unter POSIX")
def test_second_instance_is_rejected(tmp_path: Path) -> None:
    lock = tmp_path / "lock"
    with single_instance(lock), pytest.raises(AlreadyRunningError), single_instance(lock):
        pass


def test_healthcheck_reports_missing_catalog(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    assert cli.main(["healthcheck"]) == 1
    (tmp_path / "catalog.json").touch()
    assert cli.main(["healthcheck"]) == 0


@pytest.mark.parametrize(
    "env", [{"UPDATE_HOUR": "24"}, {"DOWNLOAD_WORKERS": "0"}, {"DWD_BASE_URL": "http://unsicher/"}]
)
def test_invalid_configuration_is_rejected(env: dict[str, str]) -> None:
    with pytest.raises(ValueError, match="muss"):
        Settings.from_env(env)
