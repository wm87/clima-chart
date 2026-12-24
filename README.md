<div align="center">

<img src="public/images/favicon.svg" alt="" width="72" height="72" />

# KlimaChart

**Wie stark hat sich Ihr Ort erwärmt? Messwerte von über 1.100 Wetterstationen zeigen es, Jahr für Jahr.**

[![CI](https://github.com/wm87/clima-chart/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/wm87/clima-chart/actions/workflows/ci.yml)
[![CodeQL](https://github.com/wm87/clima-chart/actions/workflows/codeql.yml/badge.svg?branch=main)](https://github.com/wm87/clima-chart/actions/workflows/codeql.yml)
[![Live-Demo](https://github.com/wm87/clima-chart/actions/workflows/pages.yml/badge.svg?branch=main)](https://github.com/wm87/clima-chart/actions/workflows/pages.yml)
[![Lizenz: MIT](https://img.shields.io/badge/Lizenz-MIT-137b72.svg)](LICENSE)

### [Live-Demo öffnen →](https://wm87.github.io/clima-chart/)

[Schnellstart](#schnellstart) · [Architektur](docs/architecture.md) · [Mitwirken](CONTRIBUTING.md) · [Änderungen](CHANGELOG.md)

<a href="https://wm87.github.io/clima-chart/">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/dashboard-overview.png" />
    <img src="docs/assets/journey.webp" alt="Zeitreise in KlimaChart: Deutschland als Relief aus Säulen, das sich von 1881 bis 2025 von Blau nach Rot verfärbt und hebt" width="900" />
  </picture>
</a>

</div>

## Überblick

Der Deutsche Wetterdienst (DWD) veröffentlicht historische Messungen als einzelne Archive je Station. KlimaChart macht daraus eine Antwort, die jeder versteht: Ort eingeben und sehen, wie viel wärmer es dort geworden ist.

- **Zeitreise in 3D:** Deutschland als Relief aus Tausenden Säulen, die sich von 1881 bis heute heben, senken und verfärben. Wer mag, hört die Erwärmung auch
- **Für den eigenen Ort:** Suche nach Ort, Postleitzahl oder Station, ein Klick ins Modell oder der eigene Standort
- **Für das eigene Leben:** Geburtsjahr eingeben und sehen, wie viel davon man selbst erlebt hat
- **In Klartext:** Vergleich mit 1961–1990, Klimastreifen, Rang und Rekordjahre zu jeder Station
- **Im Detail:** Jahreswerte, Zehnjahresmittel und Niederschlag, auch als Tabelle und CSV
- **Zum Weitergeben:** jede Station hat einen eigenen Link
- **Für alle:** mit Tastatur und Screenreader bedienbar, automatisch nach WCAG 2.2 AA geprüft

<details>
<summary><strong>Weitere Ansichten</strong></summary>

**Startseite**

![KlimaChart: Deutschland als leuchtendes Relief aus Säulen, darunter die Klimastreifen seit 1881](docs/assets/dashboard-overview.png)

**1940, das kälteste Jahr der Reihe**

![Deutschland im Jahr 1940: ein blaues, eingesunkenes Relief](docs/assets/journey-1940.png)

**Station, Karte und Verlauf**

![Stationskarte, Ergebnis für den Hohenpeißenberg und Temperaturverlauf seit 1781](docs/assets/station.png)

**Auf dem Handy**

<img src="docs/assets/dashboard-mobile.png" alt="Mobile Ansicht von KlimaChart" width="360" />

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
| Frontend | TypeScript, Vite, WebGL 2, Leaflet, Chart.js          |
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
- **Karte und Ortssuche:** [© OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), Ortssuche über [Nominatim](https://operations.osmfoundation.org/policies/nominatim/). Kartenbilder und eingegebene Orte ruft der Browser direkt dort ab. Der eigene Standort wird nur im Browser ausgewertet und nicht übertragen.
- **Umriss Deutschlands:** [Natural Earth](https://www.naturalearthdata.com/), gemeinfrei.
- **Schrift:** [Archivo](https://github.com/Omnibus-Type/Archivo), [SIL Open Font License](public/licenses/archivo.txt).
- **Klimastreifen:** nach einer Idee von [Ed Hawkins](https://showyourstripes.info/), University of Reading.

## Lizenz

Der Quellcode steht unter der [MIT-Lizenz](LICENSE). Sie gilt nicht für DWD-Daten, Kartenmaterial, Schrift und eingebundene Bibliotheken, für die deren eigene Bedingungen gelten.
