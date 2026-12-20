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

- [Warum KlimaChart?](#warum-klimatchart)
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
- Filter für Stationen mit Messdateien und Anzeige der Datenverfügbarkeit
- Stationsdetails mit Ort, Bundesland, Höhe und DWD-Stations-ID
- Jahresdiagramm mit Temperatur-Linie und Niederschlags-Balken auf getrennten
  Achsen
- Option, Lücken in der Temperaturreihe zu verbinden
- Orts- und Adresssuche, Vollbild, Maßstab, Koordinaten und URL-Kartenausschnitt
- Automatischer Datenabruf und tägliche Aktualisierung durch den Updater
- Responsive Oberfläche für Desktop und Mobilgeräte

## Technologie-Stack

| Bereich | Technologie | Verwendung |
| --- | --- | --- |
| Frontend | HTML, CSS, JavaScript-ES-Module | Statische, responsive Browseranwendung |
| Build und Entwicklung | Node.js `>=22.12`, npm `>=10.9`, Vite `8.4.4` | Entwicklungsserver und Produktionsbuild |
| Karte | Leaflet `1.9.4` | Karte, Stationslayer und Interaktionen |
| Karten-Plugins | MarkerCluster `2.0.0`, Control Geocoder `42.0.0`, Hash `0.2.1`, MousePosition `1.2.0`, Fullscreen `5.3.3`, GraphicScale `0.0.4` | Clustering, Suche und Kartenwerkzeuge |
| Diagramm | Chart.js `4.6.3` | Visualisierung von Temperatur und Niederschlag |
| Datenaufbereitung | Python `3.13`, Bash und Cron | DWD-Download und Normalisierung |
| Webserver | Nginx (Alpine-Image) | Auslieferung von Frontend und Laufzeitdaten |
| Laufzeit | Docker Compose | Getrennte Web- und Updater-Dienste |

Die direkten npm-Abhängigkeiten sind in `package.json` exakt versioniert und
über `package-lock.json` reproduzierbar installiert. Die CI verwendet Node.js
24. Für den vollständigen Betrieb sind Docker Engine und Docker Compose v2
erforderlich.

## Schnellstart mit Docker

Voraussetzungen: Docker Engine, Docker Compose v2 und Internetzugriff auf das
DWD-Open-Data-Portal sowie die Kartendienste.

```bash
git clone https://github.com/wm87/clima-chart.git
cd clima-chart
docker compose up --build -d
```

Anschließend die Anwendung unter <http://localhost:8081> öffnen. Beim ersten
Start lädt der Updater Stations- und Messdaten herunter. Dieser Initiallauf
kann mehrere Minuten dauern; der Webserver wartet auf die benötigten
Stationsdateien.

**Daten manuell aktualisieren:**

```bash
docker compose exec updater /app/update.sh
```

## Lokale Frontend-Entwicklung

Der Vite-Entwicklungsserver benötigt den Compose-Webserver für Messdateien.
Vite leitet Anfragen unter `/data` an Nginx auf Port `8081` weiter.

```bash
npm ci
docker compose up --build -d
npm run dev
```

Die Entwicklungsoberfläche ist unter <http://localhost:5173> erreichbar.
Produktionsbuild und lokale Vorschau:

```bash
npm run build
npm run preview
```

`npm run preview` liefert den Build statisch aus. Für den vollständigen
Datenzugriff müssen die Compose-Dienste weiterhin laufen.

`node_modules/` enthält lokale npm-Installationen und ist in `.gitignore` und
`.dockerignore` ausgeschlossen. Ins Repository gehören die Manifest- und
Lockdatei, nicht der installierte Abhängigkeitsbaum.

## Befehle

| Befehl | Zweck |
| --- | --- |
| `npm ci` | Abhängigkeiten exakt aus dem Lockfile installieren |
| `npm run dev` | Vite-Entwicklungsserver starten |
| `npm run build` | Produktionsdateien nach `dist/` bauen |
| `npm test` | Node-Unit-Tests und Produktionsbuild ausführen |
| `npm run preview` | Produktionsbuild lokal statisch ausliefern |
| `docker compose up --build -d` | Web- und Updater-Dienste bauen und starten |
| `docker compose exec updater /app/update.sh` | DWD-Daten manuell aktualisieren |
| `docker compose ps` | Dienststatus anzeigen |
| `docker compose logs --follow --tail=100 updater` | Updater-Logs verfolgen |
| `docker compose down` | Container stoppen |
| `make test` | Frontend, Syntax, Compose und Datenhygiene prüfen |

Healthcheck:

```bash
curl --fail --show-error http://localhost:8081/healthz
```

## Architektur und Datenfluss

```mermaid
flowchart LR
    DWD[DWD Open Data] -->|Archive und Stationsbeschreibung| U[Updater: Python, Bash, Cron]
    U --> M[(data/processed)]
    U --> G[(public/js: generierte Stationsdateien)]
    M -->|read-only Mount| N[Nginx]
    G -->|read-only Mount| N
    N -->|Frontend und Messdaten| B[Browser]
    B -->|Kacheln und Geocoding| X[Externe Kartendienste]
```

Das Frontend ist eine statische Browseranwendung. Nginx liefert den Vite-Build,
Stationsindizes und normalisierte Messdateien aus. Der Updater lädt DWD-Daten,
bereitet sie auf und schreibt sie in lokale Bind-Mounts. KlimaChart
benötigt keine Datenbank und betreibt keinen eigenen dynamischen API-Server.

| URL | Zweck |
| --- | --- |
| `/` | Webanwendung |
| `/healthz` | Nginx-Healthcheck (`200 OK`, Text `ok`) |
| `/data/measurements/<datei>.csv` | Normalisierte Messdatei einer Station |
| `/js/ConvKlimaStat.js` | Generierte Stationsdaten für den Kartenlayer |
| `/js/ConvKlimaStat.geojson` | Stationsgeometrien und Metadaten |
| `/js/array4DataNames.js` | Index der verfügbaren Stationsdateien |

## Datenhaltung und Aktualisierung

Der Updater bezieht historische jährliche Klimadaten und Stationsbeschreibungen
vom [DWD Open Data Portal](https://opendata.dwd.de/). Temperatur und
Niederschlag werden für das Frontend gemeinsam mit Stations-ID und Jahr
aufbereitet. DWD-Kennwerte für fehlende Messungen werden als `k.A.` behandelt.

Der automatische Abruf läuft täglich um **03:00 Uhr Europe/Berlin**. Bereits
laufende Aktualisierungen werden nicht parallel ausgeführt. `docker compose
down` stoppt die Container, löscht aber nicht die lokalen Dateien in den
Bind-Mounts.

| Pfad | Inhalt | Ablage |
| --- | --- | --- |
| `data/processed/measurements/` | Normalisierte Stations-CSV-Dateien | Lokal, nicht versioniert |
| `data/processed/stations/` | Stationsbeschreibung und aufbereitete Metadaten | Lokal, nicht versioniert |
| `public/js/ConvKlimaStat.js` | Generierte Stationsdaten | Lokal generiert, nicht versioniert |
| `public/js/ConvKlimaStat.geojson` | Generierte Stationsgeometrien | Lokal generiert, nicht versioniert |
| `public/js/array4DataNames.js` | Index verfügbarer Messdateien | Lokal generiert, nicht versioniert |

Mess- und Stationsdaten gehören absichtlich nicht ins Repository. `.gitignore`
und `.dockerignore` schließen sie aus; die CI prüft die Laufzeitpfade auf
versehentlich versionierte Dateien. `data/processed/.gitkeep` hält lediglich
die erforderliche Ordnerstruktur fest.

## Tests und Qualitätssicherung

`npm test` führt die Unit-Tests in Node.js für den CSV-Parser aus und erstellt
anschließend den Vite-Produktionsbuild. Die Tests decken unter anderem die
Normalisierung von Stations-IDs, deutsche Dezimalzahlen, fehlende DWD-Werte
und fehlerhafte Zeilen ab.

`make test` ergänzt diese Prüfungen um:

1. Python-Syntaxprüfung für den Updater,
2. Bash-Syntaxprüfung des Update-Skripts,
3. Validierung der Docker-Compose-Konfiguration und
4. Prüfung, dass Laufzeitdaten und `node_modules/` nicht versioniert sind.

GitHub Actions führt diese Prüfungen bei Pushes und Pull Requests aus.
Automatisierte Browser-End-to-End-Tests sind derzeit nicht eingerichtet.

## Betrieb und Sicherheit

- Compose veröffentlicht Port `8081` auf den Host-Interfaces. Die mitgelieferte
  Konfiguration bietet weder Anmeldung noch TLS und ist für lokale Nutzung
  oder eine entsprechend abgesicherte Umgebung gedacht.
- Für Internetbetrieb die Anwendung hinter einen geeigneten Reverse-Proxy mit
  TLS und Zugriffskontrolle stellen; Firewall und Datenzugriff entsprechend
  konfigurieren.
- Die Browserkarte lädt OpenStreetMap-Kacheln und nutzt einen externen
  Geocoding-Dienst. Dadurch werden Browseranfragen an externe Anbieter
  übertragen; es gibt keinen lokalen Kartenkachel- oder Geocoding-Server.
- DWD-Datenabruf und Kartenanzeige benötigen Netzwerkzugriff. Verfügbarkeit
  und Aktualisierungszeitpunkt externer Quelldaten liegen außerhalb der
  Kontrolle dieser Anwendung.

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

Fehlerberichte und Verbesserungsvorschläge können über
[GitHub Issues](https://github.com/wm87/clima-chart/issues) eingereicht werden.
Bitte keine Messdaten, Stationsdateien, Zugangsdaten oder andere nicht
öffentliche Daten an Issues anhängen.

## Lizenz

Der Quellcode dieses Projekts steht unter der **MIT License**. Maßgeblich ist
die [LICENSE](LICENSE) im Repository. Die MIT-Lizenz gilt ausschließlich für
den hier veröffentlichten Programmcode und erstreckt sich nicht auf
DWD-Messdaten, OpenStreetMap-Inhalte, Kartendienste oder die Lizenzen der
eingebundenen Drittanbieter-Bibliotheken. Für diese Inhalte gelten deren
eigene Nutzungsbedingungen und Attributionspflichten.
