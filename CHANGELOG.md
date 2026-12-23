# Änderungen

Alle nennenswerten Änderungen stehen in dieser Datei. Das Format folgt
[Keep a Changelog](https://keepachangelog.com/de/1.1.0/), die Versionierung
[Semantic Versioning](https://semver.org/lang/de/).

## [Unveröffentlicht] – 2.0.0

### Hinzugefügt

- [Live-Demo](https://wm87.github.io/clima-chart/) auf GitHub Pages mit täglichem Daten-Update
- Stationssuche nach Name oder ID, auch ohne Karte bedienbar
- Wertetabelle und Textbeschreibung als Alternative zum Diagramm
- Zugängliche Namen und Tastaturbedienung für alle Kartenmarker
- Anzeige des Datenstands; beim ersten Start wartet die Seite auf die Daten
- Unit-Tests für Frontend und Updater, Browser-Tests mit WCAG-Prüfung
- Content-Security-Policy, CodeQL-Analyse und Dependabot

### Geändert

- Frontend in TypeScript, Updater als Python-Paket ohne Cron und Root-Rechte
- Der Updater lädt nur noch neue oder geänderte DWD-Archive
- `data/processed/catalog.json` ersetzt die drei Dateien in `public/js/`
- Container laufen ohne Root-Rechte und mit schreibgeschütztem Dateisystem
- Der Entwicklungsserver ist nur noch lokal erreichbar
- Kartenlinks behalten ihr Format, Maßstab und Koordinatenanzeige sind neu umgesetzt
- Kartenwerkzeuge haben einen gemeinsamen Stil, der Filter steht neben der Stationssuche über der Karte

### Behoben

- Fehlende Jahre erscheinen als Lücke, statt die Zeitachse zu verkürzen
- Der Vollbild-Knopf fehlte auf der Karte
- Auf Handys verdeckten Suche und Filter Stationen und den Knopf für die Standardansicht
- Diagrammbeschriftungen waren verzerrt
- Sicherheits-Header fehlten bei JavaScript-, CSS- und GeoJSON-Dateien
- Ein im Browser zwischengespeicherter Index verwies auf gelöschte Messdateien
- Während eines Updates fehlten Messdaten

### Entfernt

- Verzeichnisliste unter `/measurements/`
- Abhängigkeiten `leaflet-graphicscale`, `leaflet-hash` und `leaflet-mouse-position`

### Umstieg von 1.x

Die bisherigen Container liefen als Root. Ihre Dateien müssen einmalig dem
neuen Benutzer übergeben werden:

```bash
docker compose build
docker compose run --rm --no-deps --user 0 --cap-add CHOWN --entrypoint chown updater -R 1000:1000 /data
docker compose up -d
```

Wer `KLIMACHART_UID` und `KLIMACHART_GID` setzt, verwendet diese Werte statt 1000. `public/js/` und `data/processed/stations/` werden nicht mehr benötigt.
