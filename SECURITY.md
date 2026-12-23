# Sicherheit

Sicherheitsupdates erhält die jeweils neueste Version.

## Schwachstelle melden

Bitte melden Sie Schwachstellen nicht in einem öffentlichen Issue, sondern über
[GitHub Security Advisories](https://github.com/wm87/clima-chart/security/advisories/new).
Hilfreich sind die betroffene Version, Schritte zum Nachstellen und die
möglichen Auswirkungen.

## Schutzmaßnahmen

- Beide Container laufen ohne Root-Rechte, ohne Linux-Capabilities und mit
  schreibgeschütztem Dateisystem.
- Die Content-Security-Policy erlaubt nur eigene Skripte sowie Verbindungen zu
  OpenStreetMap für Kacheln und Ortssuche.
- Der Updater prüft Verzeichnisliste, Archive und Stationsdaten, bevor er
  veröffentlichte Dateien ändert.
- CodeQL, `npm audit` und Dependabot überwachen Code und Abhängigkeiten.

Die Anwendung enthält weder Anmeldung noch TLS. Für den Betrieb im Internet
gehört sie hinter einen Reverse-Proxy, der beides übernimmt.
