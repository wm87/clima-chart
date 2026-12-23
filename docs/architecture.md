# Architektur

```mermaid
flowchart LR
    DWD[DWD Open Data] -->|neue und geänderte Archive| U[Updater: Python]
    U -->|catalog.json, measurements/| D[(data/processed)]
    D -->|nur lesend| N[Nginx]
    N -->|Anwendung und Daten| B[Browser]
    B -->|Kacheln und Ortssuche| X[OpenStreetMap]
```

KlimaChart besteht aus einer statischen Webanwendung und einem Updater. Beide
tauschen ausschließlich Dateien in `data/processed/` aus.

## Datenvertrag

| Datei                | Inhalt                                                                           |
| -------------------- | -------------------------------------------------------------------------------- |
| `catalog.json`       | Version, Erstellungszeit und alle Stationen mit dem Namen ihrer Messdatei        |
| `measurements/*.csv` | `Station;Jahr;Temperatur;Niederschlag` ohne Kopfzeile, fehlende Werte als `k.A.` |
| `.state.json`        | Interner Stand des Updaters: verarbeitete Fassung je DWD-Archiv                  |

Der Browser lädt zuerst den Katalog. `parseCatalog` weist Formate mit
unbekannter `version` ab. Ändert sich der Aufbau, muss die Version in
`catalog.py` und `catalog.ts` gemeinsam steigen.

## Ablauf eines Updates

1. Verzeichnisliste und Stationsbeschreibung laden.
2. Archive laden, deren Datum oder Größe sich geändert hat.
3. Alles prüfen und normalisieren. Bis hier bleibt der Bestand unberührt.
4. Messdateien schreiben, danach den Katalog, zuletzt Veraltetes löschen.

Jede Datei wird atomar ersetzt. Durch die Reihenfolge verweist der Katalog nie
auf eine fehlende Messdatei. Nach einem Abbruch holt der nächste Lauf die
offenen Archive nach. Schlägt ein Update fehl, folgen weitere Versuche nach 1,
5 und 30 Minuten.

## Live-Demo auf GitHub Pages

GitHub Pages liefert nur statische Dateien aus. Der Workflow
[`pages.yml`](../.github/workflows/pages.yml) führt deshalb den Updater selbst
aus und veröffentlicht dessen Ergebnis zusammen mit der Anwendung. Er startet
täglich um 09:37 Uhr UTC, auf Knopfdruck und nach jeder erfolgreichen CI auf
`main`.

- Bereits geladene Archive liegen im Actions-Cache, sodass der Updater auch dort
  nur Änderungen vom DWD abruft.
- Schlägt ein Lauf fehl, bleibt die zuletzt veröffentlichte Fassung online.
- Die Anwendung verwendet relative Pfade und bringt ihre
  Content-Security-Policy als Meta-Element mit, weil Pages keine eigenen Header
  erlaubt.

## Aufbau des Codes

| Pfad                     | Aufgabe                                                   |
| ------------------------ | --------------------------------------------------------- |
| `src/domain/`            | Katalog und Messreihen, ohne DOM und damit direkt testbar |
| `src/data/`              | Zugriffe auf den Webserver                                |
| `src/map/`, `src/chart/` | Leaflet-Karte und Chart.js-Diagramm                       |
| `src/ui/`                | Stationssuche, Detailbereich und Formatierung             |
| `services/updater/src/`  | Python-Paket des Updaters                                 |

## Entscheidungen

- **Leaflet 1.9 statt 2.0:** Version 2 ist noch eine Beta. Die Typen von
  `leaflet.markercluster` setzen sie bereits voraus, deshalb kapselt
  `src/map/clusterGroup.ts` das Plugin.
- **TypeScript 6 statt 7:** `typescript-eslint` unterstützt Version 7 noch nicht.
- **Zeitplan im Updater statt Cron:** Cron benötigt Root-Rechte und schreibt
  nicht ins Container-Log.
