# KlimaChart

[![CI](https://github.com/wm87/clima-chart/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/wm87/clima-chart/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-0a7f3f.svg)](LICENSE)

**Historische Klimadaten deutscher Wetterstationen – räumlich entdecken und
zeitlich vergleichen.**

KlimaChart verbindet Stationsstandorte, Datenverfügbarkeit und historische
Jahresmesswerte des Deutschen Wetterdienstes (DWD) in einer Anwendung. Finden
Sie Stationen auf der Karte und vergleichen Sie Temperatur und Niederschlag in
gemeinsamen Zeitreihen.

## Produktvorschau

Die Screenshots zeigen die Anwendung mit der DWD-Station Goldberg
(Mecklenburg-Vorpommern), ihren Stationsdaten und historischen Jahreswerten.

![KlimaChart-Dashboard mit ausgewählter DWD-Station Goldberg und Jahresdiagramm](docs/assets/dashboard-overview.png)

<details>
<summary>Jahresdiagramm im Detail</summary>

![Temperatur- und Niederschlagsverlauf der Station Goldberg](docs/assets/annual-series.png)

</details>

<details>
<summary>Responsive Ansicht auf Mobilgeräten</summary>

![Mobile KlimaChart-Ansicht mit Stationskarte und Jahresdiagramm](docs/assets/dashboard-mobile.png)

</details>

## Inhaltsverzeichnis

- [Warum KlimaChart?](#warum-klimachart)
- [Funktionen](#funktionen)
- [Technologie-Stack](#technologie-stack)
- [Schnellstart mit Docker](#schnellstart-mit-docker)
- [Lokale Frontend-Entwicklung](#lokale-frontend-entwicklung)
- [Befehle](#befehle)
- [Architektur und Datenfluss](#architektur-und-datenfluss)
- [Datenhaltung und Aktualisierung](#datenhaltung-und-aktualisierung)
- [Tests und Qualitätssicherung](#tests-und-qualitätssicherung)
- [Betrieb und Sicherheit](#betrieb-und-sicherheit)
- [Quellen und Attribution](#quellen-und-attribution)
- [Mitwirken](#mitwirken)
- [Lizenz](#lizenz)

## Warum KlimaChart?

Historische Stationsmessungen werden häufig als einzelne Dateien je Station
bereitgestellt. Dadurch ist es mühsam, geeignete Messreihen zu finden oder
deren zeitliche Entwicklung mit dem jeweiligen Ort in Beziehung zu setzen.

KlimaChart führt diese Schritte zusammen:

1. Stationen auf der Deutschlandkarte lokalisieren.
2. Erkennen, für welche Stationen Messdateien verfügbar sind.
3. Jahreswerte für Temperatur und Niederschlag gemeinsam betrachten.

Die Anwendung ist ein exploratives Visualisierungswerkzeug. Sie erstellt keine
Prognosen und ersetzt weder die fachliche Prüfung noch die Originaldaten und
Metadaten des DWD.

## Funktionen

- Interaktive Karte deutscher DWD-Klimastationen mit Marker-Clustering
- Stationssuche nach Name oder ID, vollständig mit der Tastatur bedienbar
- Filter für Stationen mit Messdaten und Anzeige der Datenverfügbarkeit
- Jahresdiagramm mit Temperatur und Niederschlag, Messlücken bleiben sichtbar
- Wertetabelle als zugängliche Alternative zum Diagramm
- Ortssuche, Vollbild, Maßstab, Koordinaten und teilbarer Kartenausschnitt
- Tägliche Aktualisierung, die nur geänderte DWD-Archive lädt
- Responsive Oberfläche für Desktop und Mobilgeräte

## Technologie-Stack

| Bereich   | Technologie                                           |
| --------- | ----------------------------------------------------- |
| Frontend  | TypeScript 6, Vite 8, Leaflet 1.9, Chart.js 4         |
| Updater   | Python 3.15, nur Standardbibliothek                   |
| Webserver | Nginx ohne Root-Rechte                                |
| Laufzeit  | Docker Compose                                        |
| Qualität  | ESLint, Prettier, Ruff, mypy, pytest, Playwright, axe |

Die npm-Abhängigkeiten sind exakt versioniert und über `package-lock.json`
reproduzierbar. Für den Betrieb genügt Docker mit Compose v2.

## Schnellstart mit Docker

```bash
git clone https://github.com/wm87/clima-chart.git
cd clima-chart
docker compose up --build -d
```

Die Anwendung ist danach unter <http://localhost:8081> erreichbar. Beim ersten
Start lädt der Updater rund 1.200 Archive vom DWD, das dauert einige Minuten.
Die Seite weist darauf hin und lädt die Stationen, sobald sie bereitstehen.

Unter Linux muss `data/processed` dem Benutzer mit der ID 1000 gehören. Für
andere Benutzer gilt `KLIMACHART_UID=$(id -u) KLIMACHART_GID=$(id -g)`. Den Port
ändert `KLIMACHART_PORT`.

**Daten manuell aktualisieren:**

```bash
docker compose exec updater python -m klimachart_updater update
```

## Lokale Frontend-Entwicklung

```bash
npm ci
docker compose up --build -d
npm run dev
```

Die Entwicklungsoberfläche läuft unter <http://localhost:5173>. Vite leitet
Anfragen unter `/data` an den Webserver auf Port 8081 weiter. Einrichtung und
Regeln für Beiträge stehen in [CONTRIBUTING.md](CONTRIBUTING.md).

## Befehle

| Befehl                           | Zweck                                                     |
| -------------------------------- | --------------------------------------------------------- |
| `npm run dev`                    | Entwicklungsserver starten                                |
| `npm run check`                  | Formatierung, Linting, Typen, Unit-Tests und Build prüfen |
| `npm run test:e2e`               | Browser-Tests ausführen                                   |
| `make test`                      | Alle Prüfungen für Frontend, Updater und Compose          |
| `docker compose ps`              | Dienststatus und Healthchecks anzeigen                    |
| `docker compose logs -f updater` | Updates verfolgen                                         |
| `docker compose down`            | Container stoppen, Daten bleiben erhalten                 |

## Architektur und Datenfluss

Der Updater schreibt einen Datenkatalog und normalisierte Messdateien nach
`data/processed/`. Nginx liefert sie zusammen mit der statischen Anwendung aus.
Es gibt weder Datenbank noch eigenen API-Server. Datenvertrag, Ablauf und
Entwurfsentscheidungen beschreibt [docs/architecture.md](docs/architecture.md).

| URL                              | Zweck                                            |
| -------------------------------- | ------------------------------------------------ |
| `/`                              | Webanwendung                                     |
| `/data/catalog.json`             | Stationen, Datenstand und zugehörige Messdateien |
| `/data/measurements/<datei>.csv` | Normalisierte Jahreswerte einer Station          |
| `/healthz`                       | Healthcheck des Webservers                       |

## Datenhaltung und Aktualisierung

Der Updater bezieht historische Jahreswerte und Stationsbeschreibungen vom
[DWD Open Data Portal](https://opendata.dwd.de/), täglich um **03:00 Uhr
Europe/Berlin** und beim Start, wenn die Daten älter als 24 Stunden sind. Er
lädt nur Archive, deren Datum oder Größe sich geändert hat.

Ein Update ändert veröffentlichte Dateien erst, wenn alle Daten geladen und
geprüft sind. Schlägt es vorher fehl, bleibt der bisherige Stand erhalten.

Mess- und Stationsdaten gehören nicht ins Repository. `.gitignore` schließt
`data/processed/` aus, die CI prüft das zusätzlich.

## Tests und Qualitätssicherung

- **Unit-Tests:** Datenkatalog, Messreihen und Kartenlinks im Frontend sowie
  Einlesen, Update-Ablauf, Fehlerfälle und Zeitplan im Updater
- **Browser-Tests:** Suche, Tastaturbedienung, Filter und Fehlermeldungen in
  Desktop- und Mobilgröße, dazu eine automatische Prüfung nach WCAG 2.2 AA
- **Statische Prüfung:** ESLint und TypeScript im strikten Modus, Ruff und mypy
- **Sicherheit:** CodeQL, `npm audit` und Dependabot

GitHub Actions führt alles bei Pull Requests aus. Die Browser-Tests laufen dort
gegen den fertigen Nginx-Container und prüfen auch dessen Header.

## Betrieb und Sicherheit

- Compose veröffentlicht Port 8081 auf allen Netzwerkschnittstellen. Die
  Anwendung hat weder Anmeldung noch TLS; für den Betrieb im Internet gehört
  sie hinter einen Reverse-Proxy, der beides übernimmt.
- Beide Container laufen ohne Root-Rechte und mit schreibgeschütztem
  Dateisystem. Weitere Maßnahmen und den Meldeweg für Schwachstellen nennt
  [SECURITY.md](SECURITY.md).
- Kartenkacheln und Ortssuche kommen von OpenStreetMap. Dabei werden
  Browseranfragen an externe Server übertragen.

## Quellen und Attribution

### DWD-Messdaten

- Quelle: [Deutscher Wetterdienst – Open Data](https://opendata.dwd.de/)
- Datensatz: [Historische jährliche Klimadaten (KL)](https://opendata.dwd.de/climate_environment/CDC/observations_germany/climate/annual/kl/historical/)
- Für Nachnutzung und Attribution gelten die Angaben des DWD und die
  Metadaten des jeweiligen Datensatzes. DWD-Daten sind nicht durch die
  Softwarelizenz dieses Repositories lizenziert.

### Karten und Geocoding

- Kartenkacheln: [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
- Geocoding: Leaflet Control Geocoder mit externem Anbieter. Für den
  Standardanbieter [Nominatim gelten Nutzungsbedingungen und
  Limits](https://operations.osmfoundation.org/policies/nominatim/).
- Nutzungsbedingungen und Attributionspflichten der Kartendienste gelten
  unabhängig von der Softwarelizenz.

## Mitwirken

Fehlerberichte und Vorschläge sind über
[GitHub Issues](https://github.com/wm87/clima-chart/issues) willkommen, Regeln
für Beiträge stehen in [CONTRIBUTING.md](CONTRIBUTING.md). Alle Änderungen
führt [CHANGELOG.md](CHANGELOG.md) auf.

## Lizenz

Der Quellcode dieses Projekts steht unter der **MIT License**. Maßgeblich ist
die [LICENSE](LICENSE) im Repository. Die MIT-Lizenz gilt ausschließlich für
den hier veröffentlichten Programmcode und erstreckt sich nicht auf
DWD-Messdaten, OpenStreetMap-Inhalte, Kartendienste oder die Lizenzen der
eingebundenen Drittanbieter-Bibliotheken. Für diese Inhalte gelten deren
eigene Nutzungsbedingungen und Attributionspflichten.
