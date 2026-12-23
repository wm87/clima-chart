<div align="center">

<img src="public/images/favicon.svg" alt="" width="72" height="72" />

# KlimaChart

**Über 100 Jahre Klimadaten deutscher Wetterstationen – auf der Karte entdecken, im Zeitverlauf vergleichen.**

[![CI](https://github.com/wm87/clima-chart/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/wm87/clima-chart/actions/workflows/ci.yml)
[![CodeQL](https://github.com/wm87/clima-chart/actions/workflows/codeql.yml/badge.svg?branch=main)](https://github.com/wm87/clima-chart/actions/workflows/codeql.yml)
[![Live-Demo](https://github.com/wm87/clima-chart/actions/workflows/pages.yml/badge.svg?branch=main)](https://github.com/wm87/clima-chart/actions/workflows/pages.yml)
[![Lizenz: MIT](https://img.shields.io/badge/Lizenz-MIT-137b72.svg)](LICENSE)

### [Live-Demo öffnen →](https://wm87.github.io/clima-chart/)

[Schnellstart](#schnellstart) · [Architektur](docs/architecture.md) · [Mitwirken](CONTRIBUTING.md) · [Änderungen](CHANGELOG.md)

<a href="https://wm87.github.io/clima-chart/#10/53.606/12.103">
  <img src="docs/assets/dashboard-overview.png" alt="KlimaChart mit der Station Goldberg auf der Karte und ihrem Temperatur- und Niederschlagsverlauf seit 1947" width="820" />
</a>

</div>

## Überblick

Der Deutsche Wetterdienst (DWD) stellt historische Messungen als einzelne Archive je Station bereit. KlimaChart macht daraus eine Anwendung: Station auf der Karte finden, Datenlage erkennen, Temperatur und Niederschlag über Jahrzehnte vergleichen.

- **Karte mit allen Stationen:** gruppierte Marker, Filter nach Datenlage, Ortssuche und teilbarer Kartenausschnitt
- **Direkte Suche:** jede Station über Name oder ID, vollständig mit der Tastatur bedienbar
- **Ehrliche Zeitreihen:** Jahreswerte auf gleichmäßiger Zeitachse, Messlücken bleiben sichtbar
- **Barrierefrei gedacht:** Wertetabelle und Textbeschreibung zum Diagramm, automatisch nach WCAG 2.2 AA geprüft
- **Immer aktuell:** tägliches Update, das nur geänderte DWD-Archive lädt

<details>
<summary><strong>Weitere Ansichten</strong></summary>

|                             Jahresverlauf                             |                               Mobil                                |
| :-------------------------------------------------------------------: | :----------------------------------------------------------------: |
| ![Jahresdiagramm der Station Goldberg](docs/assets/annual-series.png) | ![Mobile Ansicht von KlimaChart](docs/assets/dashboard-mobile.png) |

</details>

KlimaChart ist ein Werkzeug zur Erkundung. Es erstellt keine Prognosen und ersetzt nicht die fachliche Prüfung der Originaldaten.

## Schnellstart

Zum Ausprobieren genügt die [Live-Demo](https://wm87.github.io/clima-chart/). Für den eigenen Betrieb wird nur Docker mit Compose v2 benötigt:

```bash
git clone https://github.com/wm87/clima-chart.git
cd clima-chart
docker compose up --build -d
```

Danach läuft die Anwendung unter <http://localhost:8081>. Beim ersten Start lädt der Updater rund 1.200 Archive vom DWD. Das dauert einige Minuten, die Seite zeigt die Stationen anschließend von selbst an.

### Konfiguration

| Variable                           | Standard | Bedeutung                                          |
| ---------------------------------- | -------- | -------------------------------------------------- |
| `KLIMACHART_PORT`                  | `8081`   | Port der Webanwendung                              |
| `KLIMACHART_UID`, `KLIMACHART_GID` | `1000`   | Besitzer von `data/processed`, wichtig unter Linux |

Updates laufen täglich um 03:00 Uhr (Europe/Berlin) und beim Start, wenn die Daten älter als 24 Stunden sind. Von Hand startet ein Update so:

```bash
docker compose exec updater python -m klimachart_updater update
```

## Architektur

```mermaid
flowchart LR
    DWD[DWD Open Data] -->|geänderte Archive| U[Updater<br/>Python]
    U -->|Katalog und Messdaten| D[(Dateien)]
    D --> N[Nginx<br/>eigener Betrieb]
    D --> P[GitHub Pages<br/>Live-Demo]
    N --> B[Browser]
    P --> B
```

Der Updater prüft und normalisiert die DWD-Daten und schreibt sie als statische Dateien. Die Webanwendung liest nur diese Dateien, eine Datenbank oder ein eigener API-Server ist nicht nötig. Datenformat, Update-Ablauf und Entwurfsentscheidungen stehen in [docs/architecture.md](docs/architecture.md).

| Bereich  | Technologie                                           |
| -------- | ----------------------------------------------------- |
| Frontend | TypeScript, Vite, Leaflet, Chart.js                   |
| Updater  | Python, nur Standardbibliothek                        |
| Betrieb  | Docker Compose, Nginx, GitHub Pages                   |
| Qualität | ESLint, Prettier, Ruff, mypy, pytest, Playwright, axe |

## Entwicklung

```bash
npm ci
docker compose up --build -d
npm run dev
```

Der Entwicklungsserver läuft unter <http://localhost:5173> und bezieht die Messdaten vom Container auf Port 8081.

| Befehl             | Zweck                                            |
| ------------------ | ------------------------------------------------ |
| `npm run check`    | Format, Linting, Typen, Unit-Tests und Build     |
| `npm run test:e2e` | Browser-Tests in Desktop- und Mobilgröße         |
| `make test`        | alle Prüfungen für Frontend, Updater und Compose |

Die CI führt alle Prüfungen bei jedem Pull Request aus, die Browser-Tests zusätzlich gegen den fertigen Container. Einrichtung und Regeln für Beiträge beschreibt [CONTRIBUTING.md](CONTRIBUTING.md).

## Sicherheit

Beide Container laufen ohne Root-Rechte und mit schreibgeschütztem Dateisystem, eine Content-Security-Policy erlaubt nur eigene Skripte. Anmeldung und TLS sind nicht enthalten: Im Internet gehört die Anwendung hinter einen Reverse-Proxy. Schwachstellen bitte wie in [SECURITY.md](SECURITY.md) beschrieben melden.

## Datenquellen

- **Klimadaten:** [Deutscher Wetterdienst, historische Jahreswerte (KL)](https://opendata.dwd.de/climate_environment/CDC/observations_germany/climate/annual/kl/historical/). KlimaChart wählt daraus Temperatur und Niederschlag aus und vereinheitlicht das Format. Es gelten die [Nutzungsbedingungen des DWD](https://opendata.dwd.de/climate_environment/CDC/Terms_of_use.pdf).
- **Karte und Ortssuche:** [© OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), Ortssuche über [Nominatim](https://operations.osmfoundation.org/policies/nominatim/). Dabei ruft der Browser externe Server auf.

## Lizenz

Der Quellcode steht unter der [MIT-Lizenz](LICENSE). Sie gilt nicht für DWD-Daten, Kartenmaterial und eingebundene Bibliotheken, für die deren eigene Bedingungen gelten.
