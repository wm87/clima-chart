"""Kommandozeile: ``python -m klimachart_updater {serve,update,healthcheck}``."""

import argparse
import logging
import signal
import sys
import threading

from .config import Settings
from .dwd import DwdClient
from .locking import AlreadyRunningError, single_instance
from .scheduler import serve
from .storage import CATALOG_NAME
from .update import UpdateError, run_update

log = logging.getLogger("klimachart_updater")


def _update(settings: Settings) -> bool:
    try:
        with single_instance():
            run_update(settings, DwdClient(settings.base_url))
    except AlreadyRunningError:
        log.warning("Es läuft bereits ein Update, dieser Aufruf wird übersprungen")
    except UpdateError as exc:
        log.error("Update abgebrochen, bisherige Daten bleiben erhalten: %s", exc)
        return False
    except Exception:
        log.exception("Unerwarteter Fehler beim Update")
        return False
    return True


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="klimachart_updater", description=__doc__)
    parser.add_argument("command", choices=("serve", "update", "healthcheck"))
    command = parser.parse_args(argv).command
    settings = Settings.from_env()

    if command == "healthcheck":
        return 0 if (settings.data_dir / CATALOG_NAME).is_file() else 1

    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(message)s",
        datefmt="%Y-%m-%dT%H:%M:%S%z",
        stream=sys.stdout,
    )
    if command == "update":
        return 0 if _update(settings) else 1

    stop = threading.Event()
    for signum in (signal.SIGTERM, signal.SIGINT):
        signal.signal(signum, lambda *_: stop.set())
    serve(settings, lambda: _update(settings), stop)
    return 0


if __name__ == "__main__":
    sys.exit(main())
