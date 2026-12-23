"""Konfiguration des Updaters aus Umgebungsvariablen."""

import os
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path

DEFAULT_BASE_URL = (
    "https://opendata.dwd.de/climate_environment/CDC/observations_germany/"
    "climate/annual/kl/historical/"
)


@dataclass(frozen=True, slots=True)
class Settings:
    data_dir: Path
    base_url: str = DEFAULT_BASE_URL
    download_workers: int = 4
    update_hour: int = 3
    timezone: str = "Europe/Berlin"

    def __post_init__(self) -> None:
        if not 0 <= self.update_hour <= 23:
            raise ValueError("UPDATE_HOUR muss zwischen 0 und 23 liegen")
        if not 1 <= self.download_workers <= 8:
            raise ValueError("DOWNLOAD_WORKERS muss zwischen 1 und 8 liegen")
        if not self.base_url.startswith("https://") or not self.base_url.endswith("/"):
            raise ValueError("DWD_BASE_URL muss mit https:// beginnen und mit / enden")

    @classmethod
    def from_env(cls, env: Mapping[str, str] = os.environ) -> Settings:
        return cls(
            data_dir=Path(env.get("DATA_DIR", "/data")),
            base_url=env.get("DWD_BASE_URL", DEFAULT_BASE_URL),
            download_workers=int(env.get("DOWNLOAD_WORKERS", "4")),
            update_hour=int(env.get("UPDATE_HOUR", "3")),
            timezone=env.get("TZ", "Europe/Berlin"),
        )
