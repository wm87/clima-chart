"""Dateizugriffe auf das Datenverzeichnis.

Das Verzeichnis ist meist ein Bind-Mount und unter Docker Desktop langsam.
Deshalb hält ``State`` fest, welche Archivfassung bereits verarbeitet ist.
"""

import json
import os
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

CATALOG_NAME = "catalog.json"
HISTORY_NAME = "history.json"
STATE_NAME = ".state.json"
MEASUREMENTS_DIR = "measurements"
TMP_PREFIX = ".tmp-"

_STATE_VERSION = 1
_REPLACE_ATTEMPTS = 5


@dataclass(frozen=True, slots=True)
class Processed:
    """Ergebnis eines Archivs; ``file`` ist ``None``, wenn es keine Jahreswerte enthielt."""

    signature: str
    file: str | None


type State = dict[str, Processed]


def write_atomic(target: Path, content: str) -> None:
    tmp = target.with_name(TMP_PREFIX + target.name)
    tmp.write_text(content, encoding="utf-8", newline="")
    for attempt in range(1, _REPLACE_ATTEMPTS + 1):
        try:
            os.replace(tmp, target)
            return
        except PermissionError:
            # Windows sperrt Dateien, die der Webserver gerade ausliefert
            if attempt == _REPLACE_ATTEMPTS:
                raise
            time.sleep(0.2 * attempt)


def load_state(data_dir: Path) -> State:
    """Lädt den letzten Stand; bei fehlender oder unlesbarer Datei wird alles neu geladen."""
    try:
        raw: Any = json.loads((data_dir / STATE_NAME).read_text(encoding="utf-8"))
        if raw["version"] != _STATE_VERSION:
            return {}
        return {
            name: Processed(entry["signature"], entry["file"])
            for name, entry in raw["archives"].items()
        }
    except FileNotFoundError, ValueError, KeyError, TypeError, AttributeError:
        return {}


def save_state(data_dir: Path, state: State) -> None:
    archives = {
        name: {"signature": entry.signature, "file": entry.file}
        for name, entry in sorted(state.items())
    }
    content = json.dumps({"version": _STATE_VERSION, "archives": archives}, indent=1)
    write_atomic(data_dir / STATE_NAME, content)
