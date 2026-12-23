# Mitwirken

Fehlerberichte und Vorschläge sind über
[GitHub Issues](https://github.com/wm87/clima-chart/issues) willkommen.
Sicherheitslücken bitte wie in [SECURITY.md](SECURITY.md) beschrieben melden.

## Einrichtung

Benötigt werden Node.js ab 24, Python ab 3.14 und Docker mit Compose v2.

```bash
npm ci
python3 -m venv .venv && . .venv/bin/activate
make install
docker compose up --build -d
npm run dev
```

Der Entwicklungsserver läuft unter <http://localhost:5173> und bezieht die
Messdaten vom Webserver auf Port 8081.

## Vor einem Pull Request

```bash
make test
npx playwright install chromium
npm run test:e2e
```

Mit `PLAYWRIGHT_CHANNEL=chrome` oder `msedge` nutzen die Browser-Tests einen
bereits installierten Browser. Mit `BASE_URL=http://localhost:8081` laufen sie
gegen den Container und prüfen zusätzlich dessen Header.

- Verhaltensänderungen brauchen einen Test, der ohne die Änderung fehlschlägt.
- Browser-Tests rufen keine externen Dienste auf.
- Nutzersichtbare Änderungen kommen in [CHANGELOG.md](CHANGELOG.md).
- Messdaten, Stationsdateien und Zugangsdaten gehören nicht ins Repository.
