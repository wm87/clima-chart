# Architektur

```mermaid
flowchart LR
    DWD[DWD Open Data] -->|neue und geänderte Archive| U[Updater: Python]
    U -->|catalog.json, history.json, measurements/| D[(data/processed)]
    D -->|nur lesend| N[Nginx]
    N -->|Anwendung und Daten| B[Browser]
    B -->|Kacheln und Ortssuche| X[OpenStreetMap]
```

KlimaChart besteht aus einer statischen Webanwendung und einem Updater. Beide
tauschen ausschließlich Dateien in `data/processed/` aus.

## Datenvertrag

| Datei                | Inhalt                                                                                               |
| -------------------- | ---------------------------------------------------------------------------------------------------- |
| `catalog.json`       | Version, Erstellungszeit, Deutschlandmittel und alle Stationen mit Messdatei, Zeitraum und Erwärmung |
| `history.json`       | Abweichung je Station und Jahr seit 1881 in Zehntelgrad, Grundlage der Zeitreise                     |
| `measurements/*.csv` | `Station;Jahr;Temperatur;Niederschlag` ohne Kopfzeile, fehlende Werte als `k.A.`                     |
| `.state.json`        | Interner Stand des Updaters: verarbeitete Fassung je DWD-Archiv                                      |

Der Browser lädt zuerst den Katalog, danach die Zeitreise. `parseCatalog` und
`parseHistory` weisen Formate mit unbekannter `version` ab. Ändert sich der
Aufbau, muss die Version in `catalog.py`, `catalog.ts` und `history.ts` gemeinsam
steigen. Der Updater erneuert die Daten dann beim nächsten Start von selbst.

## Wie die Erwärmung berechnet wird

Maßstab ist das Mittel der Jahre 1961 bis 1990. Ein Zeitraum zählt nur, wenn
mindestens 80 % seiner Jahre einen Temperaturwert haben.

- **Station:** Mittel der letzten zehn Jahre minus Mittel der Referenzperiode.
- **Deutschland:** Jede Station wird mit ihrem eigenen Referenzmittel verglichen,
  gemittelt werden die Abweichungen. So verfälschen neue, geschlossene oder
  hoch gelegene Stationen das Ergebnis nicht. Ein Jahr zählt ab 50 Stationen,
  die Reihe beginnt 1881.

Zur Kontrolle wurde das Ergebnis im Dezember 2026 für 13 Jahre zwischen 1940 und
2024 mit dem veröffentlichten Gebietsmittel des DWD verglichen. Die Abweichung
lag jeweils bei höchstens 0,1 °C.

Orte und Standorte führen zur nächsten Station mit einem Wert für `warming`. Ihn
berechnet der Updater nur, wenn Referenzperiode und jüngstes Jahrzehnt
ausreichend abgedeckt sind.

## Zeitreise und Modell

Das Modell teilt Deutschland in Waben von 9,5 km Abstand, auf kleinen
Bildschirmen 12,5 km. Farbe und Höhe einer Säule zeigen dieselbe Größe: die
Abweichung vom Mittel 1961–1990.

- **Schätzung zwischen den Stationen:** Jede Säule erhält den Mittelwert aller
  Stationen mit Messwert, gewichtet mit 1 / (d² + 24²)², d in Kilometern. Die
  weißen Punkte zeigen, wo im jeweiligen Jahr wirklich gemessen wurde.
- **Haltepunkte:** Die Zeitreise verweilt am Anfang, im kältesten und wärmsten
  Jahr, beim Einbruch der Messungen 1945 und im letzten Jahr, das kühler war als
  die Referenz. `findMoments` leitet sie aus den Daten ab.
- **Tempo:** Höchstens sechs Jahre je Sekunde. So wechselt keine Fläche öfter als
  dreimal je Sekunde zwischen Hell und Dunkel (WCAG 2.3.1).
- **Klang:** Je wärmer das Jahr, desto höher der Ton, auf einer pentatonischen
  Leiter. Er entsteht im Browser und startet nur auf Knopfdruck.
- **Rücksicht:** Wer Bewegung im System reduziert hat, sieht Standbilder und
  startet die Zeitreise selbst. Außerhalb des Bildes ruht das Modell. Bei
  langsamer Grafik sinkt die Auflösung. Ohne WebGL 2 oder ohne `history.json`
  entfällt nur das Modell.

## Ablauf eines Updates

1. Verzeichnisliste und Stationsbeschreibung laden.
2. Archive laden, deren Datum oder Größe sich geändert hat.
3. Alles prüfen und normalisieren. Bis hier bleibt der Bestand unberührt.
4. Messdateien, Zeitreise und Katalog schreiben, zuletzt Veraltetes löschen.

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

| Pfad                     | Aufgabe                                                                             |
| ------------------------ | ----------------------------------------------------------------------------------- |
| `src/domain/`            | Katalog, Messreihen, Auswertung und Entfernungen, ohne DOM und damit direkt testbar |
| `src/scene/`             | 3D-Modell: Umriss, Wabenraster, Kamera und WebGL-Zeichnung                          |
| `src/journey/`           | Ablauf der Zeitreise und Klang                                                      |
| `src/data/`              | Zugriffe auf den Webserver und die Ortssuche                                        |
| `src/map/`, `src/chart/` | Leaflet-Karte und Chart.js-Diagramm                                                 |
| `src/ui/`                | Startbereich, Klimastreifen, Suche, Stationskarte und Formatierung                  |
| `services/updater/src/`  | Python-Paket des Updaters                                                           |

## Entscheidungen

- **WebGL ohne 3D-Bibliothek:** Das Modell besteht aus einer einzigen, vielfach
  gezeichneten Säule. Dafür genügen rund 20 kB eigener Code statt mehrerer
  hundert Kilobyte.
- **Leaflet 1.9 statt 2.0:** Version 2 ist noch eine Beta. Die Typen von
  `leaflet.markercluster` setzen sie bereits voraus, deshalb kapselt
  `src/map/clusterGroup.ts` das Plugin.
- **TypeScript 6 statt 7:** `typescript-eslint` unterstützt Version 7 noch nicht.
- **Zwei Diagramme statt zweier Achsen:** Temperatur und Niederschlag in einem
  Diagramm legen Zusammenhänge nahe, die nur von der Skalierung abhängen.
- **Zeitplan im Updater statt Cron:** Cron benötigt Root-Rechte und schreibt
  nicht ins Container-Log.
