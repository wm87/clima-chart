"""Dauerbetrieb: ein Update beim Start, falls nötig, danach täglich zur festen Uhrzeit."""

import json
import logging
import threading
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from .catalog import SCHEMA_VERSION
from .config import Settings
from .storage import CATALOG_NAME

MAX_CATALOG_AGE = timedelta(hours=24)
RETRY_DELAYS = (timedelta(minutes=1), timedelta(minutes=5), timedelta(minutes=30))

log = logging.getLogger(__name__)


def next_run(now: datetime, hour: int, timezone: str) -> datetime:
    local = now.astimezone(ZoneInfo(timezone))
    candidate = local.replace(hour=hour, minute=0, second=0, microsecond=0)
    if candidate <= local:
        candidate = (local + timedelta(days=1)).replace(
            hour=hour, minute=0, second=0, microsecond=0
        )
    return candidate.astimezone(UTC)


def is_stale(catalog: Path, now: datetime) -> bool:
    """Wahr, wenn Daten fehlen, aus einer älteren Version stammen oder ein Lauf ausgefallen ist."""
    try:
        modified = datetime.fromtimestamp(catalog.stat().st_mtime, UTC)
        if json.loads(catalog.read_text(encoding="utf-8"))["version"] != SCHEMA_VERSION:
            return True
    except FileNotFoundError, ValueError, KeyError, TypeError:
        return True
    return now - modified > MAX_CATALOG_AGE


def serve(
    settings: Settings,
    update: Callable[[], bool],
    stop: threading.Event,
    clock: Callable[[], datetime] = lambda: datetime.now(UTC),
) -> None:
    failures = 0
    due = is_stale(settings.data_dir / CATALOG_NAME, clock())
    while not stop.is_set():
        if due:
            failures = 0 if update() else failures + 1
        now = clock()
        run_at = next_run(now, settings.update_hour, settings.timezone)
        if failures:
            run_at = min(run_at, now + RETRY_DELAYS[min(failures, len(RETRY_DELAYS)) - 1])
        log.info("Nächstes Update: %s", run_at.astimezone(ZoneInfo(settings.timezone)).isoformat())
        due = not stop.wait((run_at - now).total_seconds())
