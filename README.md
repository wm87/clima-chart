# KlimaChart

KlimaChart ist eine containerisierte Webanwendung zur Visualisierung historischer
Jahreswerte deutscher Wetterstationen des Deutschen Wetterdienstes (DWD).

Die Karte zeigt Stationen, Datenverfügbarkeit und Temperatur-/Niederschlagsreihen.
Stationen mit Messdaten werden grün, Stationen ohne Daten rot und die ausgewählte
Station blau dargestellt.

## Features

- Interaktive, responsive Leaflet-Karte
- Marker-Clustering und Stationenfilter
- Geocodierung, Vollbild, Maßstab, Mausposition und URL-Hash
- Temperatur- und Niederschlagsdiagramm mit Chart.js
- Automatische Datenaktualisierung per Cron
- Robuste Verarbeitung und Validierung von DWD-Daten
- Nginx-Endpunkt `/healthz`
- Docker-Healthchecks und tägliche Datenaktualisierung
- Mess- und Stationsdaten werden lokal erzeugt und nicht versioniert

## Vorschau

![KlimaChart-Anwendungsansicht](docs/assets/screenshot.png)

## Schnellstart

Voraussetzungen:

- Docker Engine mit Docker Compose
- Optional: mindestens 2 GB freier Arbeitsspeicher

```bash
docker compose up --build -d
```

Die Anwendung ist danach unter <http://localhost:8081> erreichbar.

Status und Logs:

```bash
docker compose ps
docker compose logs -f updater
curl http://localhost:8081/healthz
```

Neuaufbau mit aktuellen Daten:

```bash
docker compose exec updater /app/update.sh
```

Komplette Installation stoppen und entfernen:

```bash
docker compose down
```

## Daten aktualisieren

Der Updater lädt täglich um 03:00 Uhr Europe/Berlin Daten vom DWD-Open-Data-Server.
Ein manuelles Update lässt sich jederzeit starten:

```bash
docker compose exec updater /app/update.sh
```

Der Prozess:

1. Lädt historische Jahreswerte und Stationsbeschreibung herunter.
2. Prüft, ob ZIP-Archive und Messdaten vorhanden sind.
3. Extrahiert und normalisiert CSV-Dateien.
4. Aktualisiert Stationsliste und GeoJSON.
5. Erstellt die Dateiliste für das Frontend.

Nicht gültige Koordinaten, fehlende Messwerte und unvollständige CSV-Zeilen werden
übersprungen beziehungsweise als `k.A.` dargestellt.

## Projektstruktur

```text
.
├── docker-compose.yml
├── package.json             Frontend-Abhängigkeiten und npm-Befehle
├── package-lock.json        Reproduzierbare npm-Installation
├── vite.config.js           Entwicklungsserver und Build-Konfiguration
├── index.html               Vite-Einstiegspunkt
├── src/                     Anwendungscode und Styles
├── public/
│   ├── images/              Favicon und statische Bilder
│   └── js/                  Vom Updater erzeugte Stationsdaten
├── docs/assets/             Dokumentationsbilder
├── data/processed/          Lokale Laufzeitdaten (Git-ignoriert)
│   ├── measurements/       Persistierte Jahreswerte
│   └── stations/           Stationsmetadaten
├── services/updater/
│   ├── Dockerfile
│   ├── start.sh            Initialisiert fehlende Daten, startet Cron
│   ├── update.sh           Download und Cron-Prozess
│   ├── clearStationen.py   Stationsbeschreibung normalisieren
│   ├── createGEOJSON.py    GeoJSON erzeugen
│   └── createArray4DataNames.py
└── deploy/nginx/
    ├── Dockerfile
    └── default.conf         Nginx-Konfiguration
```

`data/processed/` und die generierten Dateien unter `public/js/` sind lokale
Laufzeitdaten. Sie sind in `.gitignore` und `.dockerignore` ausgeschlossen. Beim ersten
Start lädt der Updater die DWD-Daten herunter; auf einem frischen Checkout kann dieser
Schritt mehrere Minuten dauern.

## Entwicklung

Voraussetzungen: Node.js 24+ und npm. Abhängigkeiten installieren und Vite-Devserver
starten:

```bash
npm ci
npm run dev
```

Der Devserver ist unter <http://localhost:5173> erreichbar. Die Daten-API wird an den
lokalen Docker-Webserver auf Port 8081 weitergeleitet; diesen daher für Messdaten
ebenfalls starten. Für Build und lokale Vorschau:

```bash
npm run build
npm run preview
```

Die Produktionsseite wird mit `npm run build` in `dist` erzeugt. Die Docker-
Webserver-Image baut diese Seite in einem Node-Build-Stage und liefert ausschließlich
die statischen Artefakte mit Nginx aus. npm-Abhängigkeiten sind exakt versioniert und
über `package-lock.json` reproduzierbar installiert.

Updater-Syntax und Compose-Konfiguration prüfen:

```bash
python3 -m compileall -q services/updater
bash -n services/updater/update.sh
docker compose config
```

## Datenquelle und Attribution

Meteorologische Daten:

- **Quelle:** Deutscher Wetterdienst (DWD)
- **Datenportal:** <https://opendata.dwd.de/>
- **Datensatz:** Historische Jahreswerte, Klimastationen

Die DWD-Daten werden unter den Bedingungen des DWD-Open-Data-Angebots bereitgestellt.
Für konkrete Nachnutzungsrechte ist die jeweilige Metadaten-/Lizenzseite des DWD maßgeblich.

Kartendarstellung:

- OpenStreetMap-Kartenkacheln
- Leaflet und Leaflet Plugins
- Chart.js

OpenStreetMap-Inhalte sind der
[OpenStreetMap Attribution](https://www.openstreetmap.org/copyright) unterworfen.

## Lizenz

Der Quellcode dieses Projekts ist unter der MIT-Lizenz lizenziert (siehe
[LICENSE](./LICENSE)). Die meteorologischen DWD-Daten sind davon ausgenommen und
unterliegen den jeweiligen Nutzungsbedingungen des DWD.
