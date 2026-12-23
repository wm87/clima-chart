"""Zugriff auf das DWD-Open-Data-Verzeichnis."""

import http.client
import io
import logging
import re
import threading
import time
import zipfile
from dataclasses import dataclass
from typing import Protocol
from urllib.parse import urlsplit

STATION_LIST_NAME = "KL_Jahreswerte_Beschreibung_Stationen.txt"

_ARCHIVE_LINK = re.compile(r'href="(jahreswerte_KL_[^"/]+\.zip)"')
_ARCHIVE_ENTRY = re.compile(
    r'href="(jahreswerte_KL_\d{5}_\d{8}_\d{8}_hist\.zip)">[^<]*</a>\s+'
    r"(\d{2}-\w{3}-\d{4} \d{2}:\d{2}(?::\d{2})?)\s+(\d+)"
)
_PRODUCT_NAME = re.compile(r"produkt_klima_jahr_\d{8}_\d{8}_\d{5}\.txt")

_ATTEMPTS = 4
_TIMEOUT_SECONDS = 30
_USER_AGENT = "climate-data-updater/2.0"

log = logging.getLogger(__name__)


class DwdError(Exception):
    """Der DWD-Server liefert nicht die erwarteten Daten."""


@dataclass(frozen=True, slots=True)
class Archive:
    """Ein Stationsarchiv; die Signatur ändert sich mit jeder neuen Fassung."""

    name: str
    signature: str


class Source(Protocol):
    def list_archives(self) -> list[Archive]: ...

    def fetch(self, name: str) -> bytes: ...


def parse_listing(html: str) -> list[Archive]:
    archives = [
        Archive(name, f"{modified}|{size}") for name, modified, size in _ARCHIVE_ENTRY.findall(html)
    ]
    linked = len(_ARCHIVE_LINK.findall(html))
    if not archives:
        raise DwdError("Verzeichnisliste enthält keine Stationsarchive")
    if len(archives) != linked:
        raise DwdError(
            f"Format der Verzeichnisliste unbekannt: {len(archives)} von {linked} Einträgen lesbar"
        )
    return archives


def extract_product(archive: bytes) -> tuple[str, str]:
    """Liefert Name und Inhalt der Messdatei aus einem Stationsarchiv."""
    try:
        with zipfile.ZipFile(io.BytesIO(archive)) as zip_file:
            names = [name for name in zip_file.namelist() if _PRODUCT_NAME.fullmatch(name)]
            if len(names) != 1:
                raise DwdError(f"{len(names)} Messdateien im Archiv, genau eine erwartet")
            return names[0], zip_file.read(names[0]).decode("latin-1")
    except zipfile.BadZipFile as exc:
        raise DwdError(f"Archiv ist beschädigt: {exc}") from exc


class DwdClient:
    """HTTPS-Client mit Wiederholungen und einer dauerhaften Verbindung je Thread."""

    def __init__(self, base_url: str, retry_delay: float = 1.0) -> None:
        url = urlsplit(base_url)
        self._host = url.netloc
        self._path = url.path
        self._retry_delay = retry_delay
        self._local = threading.local()

    def list_archives(self) -> list[Archive]:
        return parse_listing(self.fetch("").decode("utf-8", errors="replace"))

    def fetch(self, name: str) -> bytes:
        for attempt in range(1, _ATTEMPTS + 1):
            try:
                return self._request(name)
            except (OSError, http.client.HTTPException, DwdError) as exc:
                self._disconnect()
                if attempt == _ATTEMPTS:
                    raise DwdError(f"{name or 'Verzeichnisliste'} nicht ladbar: {exc}") from exc
                log.warning("Versuch %d für %s fehlgeschlagen: %s", attempt, name or "/", exc)
                time.sleep(self._retry_delay * 2 ** (attempt - 1))
        raise AssertionError("unreachable")

    def _request(self, name: str) -> bytes:
        connection: http.client.HTTPSConnection | None = getattr(self._local, "connection", None)
        if connection is None:
            connection = http.client.HTTPSConnection(self._host, timeout=_TIMEOUT_SECONDS)
            self._local.connection = connection
        connection.request("GET", self._path + name, headers={"User-Agent": _USER_AGENT})
        response = connection.getresponse()
        body = response.read()
        if response.status != http.client.OK:
            raise DwdError(f"HTTP {response.status}")
        return body

    def _disconnect(self) -> None:
        connection: http.client.HTTPSConnection | None = getattr(self._local, "connection", None)
        if connection is not None:
            connection.close()
            self._local.connection = None
