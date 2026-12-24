"""Ablauf eines Datenupdates.

Alle Downloads und Prüfungen laufen, bevor die erste Datei geändert wird.
Danach gilt die Reihenfolge Messdateien, Zeitreise, Katalog, Aufräumen. Dadurch
verweist der Katalog zu keinem Zeitpunkt auf eine fehlende Datei.
"""

import logging
import os
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

from .catalog import build_catalog, build_history, latest_files
from .climate import evaluate
from .config import Settings
from .dwd import STATION_LIST_NAME, Archive, DwdError, Source, extract_product
from .measurements import normalize_product
from .stations import parse_stations
from .storage import (
    CATALOG_NAME,
    HISTORY_NAME,
    MEASUREMENTS_DIR,
    TMP_PREFIX,
    Processed,
    load_state,
    save_state,
    write_atomic,
)

MEASUREMENT_PREFIX = "produkt_klima_jahr_"
MAX_UNREADABLE_SHARE = 0.01
FILE_WORKERS = 8

log = logging.getLogger(__name__)


class UpdateError(Exception):
    """Das Update wurde abgebrochen, die veröffentlichten Daten sind unverändert."""


@dataclass(frozen=True, slots=True)
class UpdateResult:
    stations: int
    files: int
    downloaded: int
    removed: int


@dataclass(frozen=True, slots=True)
class _Product:
    archive: Archive
    file: str | None
    content: str


def _load_product(source: Source, archive: Archive) -> _Product | None:
    content = source.fetch(archive.name)
    try:
        name, text = extract_product(content)
    except DwdError as exc:
        log.warning("%s übersprungen: %s", archive.name, exc)
        return None
    normalized = normalize_product(text)
    if normalized is None:
        log.warning("%s enthält keine Jahreswerte", archive.name)
        return _Product(archive, None, "")
    return _Product(archive, name.removesuffix(".txt") + ".csv", normalized)


def _read_all(directory: Path, files: list[str]) -> dict[str, str]:
    """Liest parallel, weil jeder einzelne Zugriff auf einen Bind-Mount langsam ist."""
    with ThreadPoolExecutor(max_workers=FILE_WORKERS) as pool:
        contents = pool.map(lambda name: (directory / name).read_text(encoding="utf-8"), files)
        return dict(zip(files, contents, strict=True))


def run_update(settings: Settings, source: Source) -> UpdateResult:
    started = time.monotonic()
    data_dir = settings.data_dir
    measurements_dir = data_dir / MEASUREMENTS_DIR
    measurements_dir.mkdir(parents=True, exist_ok=True)
    existing = set(os.listdir(measurements_dir))

    try:
        archives = source.list_archives()
        stations = parse_stations(source.fetch(STATION_LIST_NAME).decode("latin-1"))
        if not stations:
            raise UpdateError("Stationsliste enthält keine Stationen")

        state = load_state(data_dir)
        current = {
            archive.name: state[archive.name]
            for archive in archives
            if archive.name in state
            and state[archive.name].signature == archive.signature
            and (state[archive.name].file is None or state[archive.name].file in existing)
        }
        outdated = [archive for archive in archives if archive.name not in current]
        log.info("%d Archive gelistet, %d neu oder geändert", len(archives), len(outdated))
        with ThreadPoolExecutor(max_workers=settings.download_workers) as pool:
            loaded = list(pool.map(lambda archive: _load_product(source, archive), outdated))
    except DwdError as exc:
        raise UpdateError(str(exc)) from exc

    products = [product for product in loaded if product is not None]
    unreadable = len(loaded) - len(products)
    if unreadable > len(archives) * MAX_UNREADABLE_SHARE:
        raise UpdateError(f"{unreadable} von {len(archives)} Archiven sind unlesbar")

    # Zuerst austragen: Nach einem Abbruch gelten diese Archive wieder als offen.
    save_state(data_dir, current)
    with ThreadPoolExecutor(max_workers=FILE_WORKERS) as pool:
        list(
            pool.map(
                lambda product: write_atomic(measurements_dir / product.file, product.content),
                [product for product in products if product.file is not None],
            )
        )

    state = current | {
        product.archive.name: Processed(product.archive.signature, product.file)
        for product in products
    }
    files = {entry.file for entry in state.values() if entry.file is not None}
    climate = evaluate(_read_all(measurements_dir, sorted(files)))
    file_by_station = latest_files(files)
    write_atomic(data_dir / HISTORY_NAME, build_history(file_by_station, climate))
    catalog = build_catalog(stations, file_by_station, climate, datetime.now(UTC))
    write_atomic(data_dir / CATALOG_NAME, catalog)
    save_state(data_dir, state)

    obsolete = [
        name for name in existing - files if name.startswith((MEASUREMENT_PREFIX, TMP_PREFIX))
    ]
    for name in obsolete:
        (measurements_dir / name).unlink(missing_ok=True)

    result = UpdateResult(len(stations), len(files), len(products), len(obsolete))
    log.info(
        "Update abgeschlossen: %d Stationen, %d Messdateien, %d geladen, %d entfernt (%.1f s)",
        result.stations,
        result.files,
        result.downloaded,
        result.removed,
        time.monotonic() - started,
    )
    return result
