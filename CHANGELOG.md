# Änderungen

Alle nennenswerten Änderungen stehen in dieser Datei. Das Format folgt
[Keep a Changelog](https://keepachangelog.com/de/1.1.0/), die Versionierung
[Semantic Versioning](https://semver.org/lang/de/).

## [Unveröffentlicht] – 2.0.0

### Hinzugefügt

- Startbereich mit Klimastreifen und mittlerer Erwärmung in Deutschland seit 1881
- Vergleich mit 1961–1990, Klimastreifen und Rekordjahre zu jeder Station
- Eine Suche für Ort, Postleitzahl und Station sowie „In meiner Nähe“
- Teilbare Links zu jeder Station mit Vorschaubild, Werte als CSV-Download
- [Live-Demo](https://wm87.github.io/clima-chart/) auf GitHub Pages mit täglichem Daten-Update
- Wertetabelle und Textbeschreibung als Alternative zum Diagramm
- Zugängliche Namen und Tastaturbedienung für Karte und Klimastreifen
- Anzeige des Datenstands; die Seite wartet auf Daten, die gerade erst geladen werden
- Unit-Tests für Frontend und Updater, Browser-Tests mit WCAG-Prüfung
- Content-Security-Policy, CodeQL-Analyse und Dependabot

### Geändert

- Frontend in TypeScript, Updater als Python-Paket ohne Cron und Root-Rechte
- Der Updater lädt nur noch neue oder geänderte DWD-Archive
- `data/processed/catalog.json` ersetzt die drei Dateien in `public/js/`
- Container laufen ohne Root-Rechte und mit schreibgeschütztem Dateisystem
- Der Entwicklungsserver ist nur noch lokal erreichbar
- Temperatur und Niederschlag stehen in getrennten Diagrammen, dazu das Zehnjahresmittel
- Beim Öffnen ist schon eine Station ausgewählt, die Auswahl steht neben der Karte
- Kartenlinks behalten ihr Format, Maßstab und Koordinatenanzeige sind neu umgesetzt
- Einheitliche Gestaltung mit größerer Schrift; Stationen ohne Messdaten sind zunächst ausgeblendet

### Behoben

- Fehlende Jahre erscheinen als Lücke, statt die Zeitachse zu verkürzen
- Der Vollbild-Knopf fehlte auf der Karte
- Diagrammbeschriftungen waren verzerrt
- Sicherheits-Header fehlten bei JavaScript-, CSS- und GeoJSON-Dateien
- Ein im Browser zwischengespeicherter Index verwies auf gelöschte Messdateien
- Während eines Updates fehlten Messdaten

### Entfernt

- Verzeichnisliste unter `/measurements/`
- Abhängigkeiten `leaflet-control-geocoder`, `leaflet-graphicscale`, `leaflet-hash` und `leaflet-mouse-position`

### Umstieg von 1.x

Die bisherigen Container liefen als Root. Ihre Dateien müssen einmalig dem
neuen Benutzer übergeben werden:

```bash
docker compose build
docker compose run --rm --no-deps --user 0 --cap-add CHOWN --entrypoint chown updater -R 1000:1000 /data
docker compose up -d
```

Wer `KLIMACHART_UID` und `KLIMACHART_GID` setzt, verwendet diese Werte statt 1000. `public/js/` und `data/processed/stations/` werden nicht mehr benötigt.
