# KlimaChart

[![CI](https://github.com/wm87/clima-chart/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/wm87/clima-chart/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-0a7f3f.svg)](LICENSE)

**Historische Klimadaten deutscher Wetterstationen – räumlich erkundbar und im
zeitlichen Verlauf vergleichbar.**

KlimaChart verbindet die Stationsdaten des Deutschen Wetterdienstes (DWD) mit
einer interaktiven Karte und einem Jahresdiagramm. Statt einzelne CSV-Dateien
manuell zu öffnen, lassen sich Stationen über ihre Lage finden, ihre
Datenverfügbarkeit prüfen und Temperatur- sowie Niederschlagsreihen gemeinsam
betrachten.

## Schnellstart

Voraussetzungen: Docker Engine, Docker Compose v2 und Internetzugriff für den
DWD-Datenabruf sowie die Kartenansicht.

```bash
git clone https://github.com/wm87/clima-chart.git
cd clima-chart
docker compose up --build -d
```

Anwendung öffnen: <http://localhost:8081>. Der erste Start lädt die benötigten
DWD-Daten und kann mehrere Minuten dauern.

**Daten jederzeit manuell aktualisieren:**

```bash
docker compose exec updater /app/update.sh
```

## Showcase

![Aktueller Screenshot von KlimaChart mit der Wetterstation Goldberg in Mecklenburg-Vorpommern und Temperatur- sowie Niederschlagsdiagramm](docs/assets/screenshot.png)

*Aktuelle Anwendungsansicht: DWD-Station Goldberg (Mecklenburg-Vorpommern),
Stationsmetadaten und Jahresverlauf von Temperatur und Niederschlag.*

Es gibt derzeit keine öffentlich gehostete Live-Demo. Mit dem Schnellstart unten
lässt sich die Anwendung lokal ausführen.

## Warum KlimaChart?

Historische Stationsmessungen sind wertvoll, liegen aber häufig als einzelne,
stationsbezogene Dateien vor. Das erschwert Fragen wie:

- Welche Stationen liegen in einer Region und für welche gibt es Messreihen?
- Wie haben sich Temperatur und Niederschlag an einer Station über die Jahre
  entwickelt?
- Wo endet eine Messreihe, und wo fehlen einzelne Jahreswerte?

KlimaChart stellt Stationsstandort, Metadaten, Datenverfügbarkeit und Messreihe
in einem Arbeitsablauf zusammen. Die Anwendung ist ein exploratives
Visualisierungswerkzeug; sie berechnet keine Klimaprognosen und ersetzt weder
fachliche Qualitätsprüfung noch die Originaldaten und Metadaten des DWD.

## Funktionsumfang

- Interaktive Deutschlandkarte mit DWD-Klimastationen und Marker-Clustering
- Stationsfilter „Nur Stationen mit CSV-Daten“ samt Verfügbarkeitszähler
- Stationsdetails wie Ort, Bundesland, Höhe und DWD-Stations-ID
- Jahresdiagramm: Temperatur als Linie, Niederschlag als Balken und mit
  getrennten Achsen
- Umschaltbare Verbindung von Lücken in der Temperaturreihe
- Orts-/Adresssuche, Vollbild, Maßstab, Koordinatenanzeige und Kartenansicht im
  URL-Hash
- Automatischer DWD-Datenabruf beim erstmaligen Initialisieren sowie tägliche
  Aktualisierung
- Lokale Speicherung der Laufzeitdaten außerhalb der Git-Historie

## Technischer Stack

| Bereich | Technologie | Einsatz |
| --- | --- | --- |
| Frontend | JavaScript-ES-Module, HTML, CSS | Clientseitige, statische Anwendung ohne separates API-Backend |
| Build | Node.js `>=22.12`, npm `>=10.9`, Vite `8.4.4` | Entwicklungsserver und optimierter Produktionsbuild |
| Karte | Leaflet `1.9.4` | Karte, Stationslayer und Interaktionen |
| Karten-Plugins | MarkerCluster `1.5.3`, Control Geocoder `2.4.0`, Hash `0.2.1`, MousePosition `1.0.3`, Fullscreen `5.3.3`, GraphicScale `0.0.4` | Cluster, Suche und Kartenwerkzeuge |
| Diagramm | Chart.js `4.6.3` | Temperatur-/Niederschlagsdiagramm |
| Datenaufbereitung | Python `3.13`, Bash, Cron | DWD-Download, CSV-Normalisierung und Stationsdateien |
| Webserver | Nginx (Alpine-Image) | Statische Dateien, Messdaten und Healthcheck |
| Laufzeit | Docker Compose | Getrennte Web- und Updater-Container |

Die direkten JavaScript-Abhängigkeiten sind in `package.json` exakt versioniert
und über `package-lock.json` reproduzierbar auflösbar. Die CI baut mit Node.js
24. Für lokale Frontend-Entwicklung werden Node.js `>=22.12` und npm `>=10.9`
benötigt; für den vollständigen Betrieb sind Docker Engine und Docker Compose
erforderlich.

## Architektur und Datenfluss

```mermaid
flowchart LR
    DWD[DWD Open Data] -->|ZIP-Archive und Stationsbeschreibung| U[Updater: Python, Bash, Cron]
    U --> M[(data/processed)]
    U --> G[(public/js: generierte Stationsdateien)]
    M -->|read-only Mount| N[Nginx]
    G -->|read-only Mount| N
    N -->|Frontend und Messdaten| B[Browser]
    B -->|Kartendaten und Geocodierung| OSM[Externe Karten-/Geodienste]
```

Das Frontend ist eine statische Browseranwendung. Nginx liefert den Vite-Build,
die generierten Stationsdateien und die normalisierten Mess-CSV-Dateien aus.
Der Updater lädt Daten vom DWD, bereitet sie auf und schreibt sie in lokale
Bind-Mounts. Es gibt keine Datenbank und keinen eigenen dynamischen
Anwendungsserver.

Wichtige Endpunkte:

| URL | Zweck |
| --- | --- |
| `/` | Webanwendung |
| `/healthz` | Nginx-Healthcheck (`200 OK`, Text `ok`) |
| `/data/measurements/<datei>.csv` | Messdatei für die Stationsdiagramme |
| `/js/ConvKlimaStat.js` | Generierte Stationsdaten für den Kartenlayer |
| `/js/ConvKlimaStat.geojson` | Generierte Stationsgeometrien und Metadaten |
| `/js/array4DataNames.js` | Generierter Index verfügbarer Stationsdateien |

## Docker-Betrieb und Diagnose

Beim ersten Start lädt der Updater Stations- und Messdaten herunter und
erzeugt die Frontend-Indizes. Der Initiallauf kann mehrere Minuten dauern; der
Webserver startet erst, wenn der Updater-Healthcheck die benötigten
Stationsdateien erkennt. Für den Abruf ist freier Speicherplatz entsprechend
der verfügbaren DWD-Dateien erforderlich.

Der automatische Abruf läuft täglich um **03:00 Uhr Europe/Berlin**. Ein
manueller Lauf lässt sich jederzeit mit
`docker compose exec updater /app/update.sh` starten. Bereits laufende Updates
werden nicht parallel ausgeführt.

### Diagnose und Betrieb

| Aufgabe | Befehl |
| --- | --- |
| Status anzeigen | `docker compose ps` |
| Healthcheck abfragen | `curl --fail --show-error http://localhost:8081/healthz` |
| Updater-Logs verfolgen | `docker compose logs --follow --tail=100 updater` |
| Alle Logs verfolgen | `docker compose logs --follow` |
| Daten manuell aktualisieren | `docker compose exec updater /app/update.sh` |
| Container neu bauen und starten | `docker compose up --build -d` |
| Container stoppen | `docker compose down` |

`docker compose down` entfernt die Container, nicht aber die lokalen Dateien in
`data/processed/` und `public/js/`. Diese Verzeichnisse sind Bind-Mounts des
Hosts.

## Lokale Frontend-Entwicklung

Für den Entwicklungsserver müssen die Container ebenfalls laufen: Vite leitet
Anfragen unter `/data` an den Nginx-Dienst auf Port `8081` weiter.

```bash
npm ci
docker compose up --build -d
npm run dev
```

`node_modules/` enthält lokale npm-Installationen und ist in `.gitignore` sowie
`.dockerignore` ausgeschlossen. Ins Repository gehören stattdessen
`package.json` und `package-lock.json`.

Der Vite-Entwicklungsserver ist unter <http://localhost:5173> erreichbar.
Frontend-Build und Vorschau:

```bash
npm run build
npm run preview
```

`npm run preview` stellt den erzeugten Build statisch bereit. Für den
vollständigen Datenzugriff im Entwicklungsablauf ist der Compose-Webserver
erforderlich; die `/data`-Proxyregel ist für den Vite-Entwicklungsserver
konfiguriert.

## Verfügbare Entwicklungsbefehle

| Befehl | Wirkung |
| --- | --- |
| `npm ci` | Abhängigkeiten exakt aus dem Lockfile installieren |
| `npm run dev` | Vite-Entwicklungsserver starten |
| `npm run build` | Produktionsdateien nach `dist/` bauen |
| `npm test` | Node-Unit-Tests ausführen und Produktionsbuild erstellen |
| `npm run preview` | Gebauten Frontend-Stand lokal ausliefern |
| `make install` | npm-Abhängigkeiten installieren |
| `make dev` | Vite-Entwicklungsserver starten |
| `make build` | Produktionsbuild erstellen |
| `make up` | Docker-Images bauen und Compose-Dienste starten |
| `make down` | Compose-Dienste stoppen |
| `make logs` | Compose-Logs fortlaufend anzeigen |
| `make config` | Aufgelöste Compose-Konfiguration anzeigen |
| `make test` | Build, Python-/Shell-Syntax, Compose-Konfiguration und Datentracking prüfen |

Die GitHub-Actions-CI führt die Unit-Tests, den Frontend-Build und die
Konfigurationsprüfungen aus. Die Unit-Tests prüfen die Normalisierung und
Auswertung der Stations-CSV; automatisierte Browser-End-to-End-Tests sind
derzeit nicht eingerichtet.

## Datenhaltung und Aktualisierung

Der Updater bezieht historische jährliche Klimadaten und die
Stationsbeschreibung vom [DWD Open Data Portal](https://opendata.dwd.de/).
Messdateien werden normalisiert; Temperatur und Niederschlag werden gemeinsam
mit Stations-ID und Jahr für das Frontend aufbereitet. DWD-Kennwerte für
fehlende Messungen werden als `k.A.` dargestellt.

| Pfad | Inhalt | Versionierung |
| --- | --- | --- |
| `data/processed/measurements/` | Normalisierte Stations-CSV-Dateien | Lokal, von Git und Docker-Build ausgeschlossen |
| `data/processed/stations/` | Stationsbeschreibung und aufbereitete Metadaten | Lokal, von Git und Docker-Build ausgeschlossen |
| `public/js/ConvKlimaStat.js` | Generierte Stationsdaten für das Frontend | Lokal generiert, nicht versioniert |
| `public/js/ConvKlimaStat.geojson` | Generierte Stationsgeometrien im GeoJSON-Format | Lokal generiert, nicht versioniert |
| `public/js/array4DataNames.js` | Generierter Index verfügbarer Messdateien | Lokal generiert, nicht versioniert |

Mess- und Stationsdaten sind absichtlich kein Repository-Inhalt. `.gitignore`
und `.dockerignore` schließen sie aus; die CI verhindert, dass die genannten
Laufzeitpfade versehentlich eingecheckt werden. Der Ordner
`data/processed/.gitkeep` hält lediglich die benötigte Verzeichnisstruktur
fest.

## Projektstruktur

```text
.
├── .github/workflows/ci.yml   CI für Build, Syntax, Compose und Datentracking
├── data/processed/            lokale Laufzeitdaten (Git-ignoriert)
├── deploy/nginx/              Nginx-Image und Serverkonfiguration
├── docs/assets/               README- und Dokumentationsbilder
├── public/images/             versionierte statische Bilder
├── public/js/                 generierte Stationsdateien (Git-ignoriert)
├── services/updater/          DWD-Download, Datenaufbereitung und Cron
├── src/                       Frontend-Module und Styles
├── docker-compose.yml         lokale Container-Orchestrierung
├── index.html                 Vite-Einstiegspunkt
├── package.json               Frontend-Abhängigkeiten und npm-Skripte
├── package-lock.json          reproduzierbare npm-Auflösung
└── vite.config.js             Vite-Build und Entwicklungsproxy
```

## Qualitätssicherung

Der Befehl `make test` prüft:

1. die Node-Unit-Tests und den Vite-Produktionsbuild über `npm test`,
2. die Python-Syntax des Updaters,
3. die Bash-Syntax des Update-Skripts,
4. die Docker-Compose-Konfiguration und
5. dass keine generierten Mess- oder Stationsdaten versioniert sind.

GitHub Actions führt diese Prüfungen bei Pushes und Pull Requests aus. Das ist
keine Garantie für die inhaltliche Korrektheit externer DWD-Daten oder für jede
Browser-/Betriebssystemkombination; solche Prüfungen sind nicht Teil der
aktuellen CI.

## Betriebshinweise

- Compose veröffentlicht Port `8081` auf den Host-Interfaces. Die mitgelieferte
  Konfiguration hat **keine Anmeldung und kein TLS** und ist für lokale Nutzung
  beziehungsweise eine entsprechend abgesicherte Umgebung gedacht.
- Für einen Internetbetrieb muss die Anwendung hinter einen geeigneten
  Reverse-Proxy mit TLS und Zugriffskontrolle gestellt werden; Firewall und
  Datenzugriff sind entsprechend zu konfigurieren.
- Die Browserkarte lädt OpenStreetMap-Kacheln und verwendet ein externes
  Geocoding. Dadurch entstehen Browseranfragen an externe Dienste; es gibt
  keinen lokalen Kartenkachel- oder Geocoding-Server.
- DWD-Aktualisierung und Kartenanzeige benötigen Netzwerkzugriff. Verfügbarkeit
  und Aktualisierungszeitpunkt der Quelldaten liegen außerhalb der Kontrolle
  dieser Anwendung.

## Quellen, Attribution und externe Nutzungsbedingungen

### DWD-Messdaten

- Quelle: [Deutscher Wetterdienst – Open Data](https://opendata.dwd.de/)
- Verwendeter Bestand: [Historische jährliche Klimadaten (KL)](https://opendata.dwd.de/climate_environment/CDC/observations_germany/climate/annual/kl/historical/)
- Für Nachnutzung, Attribution und eventuelle Einschränkungen gelten die
  Angaben des DWD und die Metadaten des jeweiligen Datensatzes. Die DWD-Daten
  sind nicht Teil der MIT-Lizenz dieses Programmcodes.

### Karten und Geocoding

- Kartenkacheln: [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
- Geocoding: Leaflet Control Geocoder mit externem Anbieter; für den
  Standardanbieter [Nominatim gelten Nutzungsbedingungen und
  Limits](https://operations.osmfoundation.org/policies/nominatim/).
- Attribution und Nutzungsbedingungen der Kartendienste bleiben unabhängig
  von der Softwarelizenz bestehen.

## Beiträge und Fehlerberichte

Fehlerberichte und Verbesserungsvorschläge können über
[GitHub Issues](https://github.com/wm87/clima-chart/issues) eingereicht werden.
Bitte keine Messdaten, Stationsdateien, Zugangsdaten oder andere nicht
öffentliche Daten an Issues anhängen.

## Lizenz

Der Quellcode dieses Projekts steht unter der **MIT License**. Maßgeblich ist
die [LICENSE](LICENSE) im Repository. Die MIT-Lizenz gilt ausschließlich für
den hier veröffentlichten Programmcode und erstreckt sich nicht auf
DWD-Messdaten, OpenStreetMap-Inhalte, Kartendienste oder die Lizenzen der
eingebundenen Drittanbieter-Bibliotheken. Für diese Inhalte gelten jeweils
deren eigene Nutzungsbedingungen und Attributionspflichten.
