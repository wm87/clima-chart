"""Verhindert, dass geplante und manuelle Updates gleichzeitig laufen."""

import sys
import tempfile
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

LOCK_FILE = Path(tempfile.gettempdir()) / "klimachart-updater.lock"


class AlreadyRunningError(Exception):
    """Ein anderer Prozess führt gerade ein Update aus."""


@contextmanager
def single_instance(path: Path = LOCK_FILE) -> Iterator[None]:
    with path.open("w") as handle:
        if sys.platform != "win32":
            import fcntl

            try:
                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError as exc:
                raise AlreadyRunningError from exc
        yield
