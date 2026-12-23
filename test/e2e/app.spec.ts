import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const DATA = new URL("./data/", import.meta.url);
const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

/** Beantwortet Daten- und Kartenanfragen lokal, damit kein externer Dienst belastet wird. */
async function mockNetwork(page: Page): Promise<void> {
  await page.route("https://**", (route) => route.abort());
  await page.route("https://tile.openstreetmap.org/**", (route) =>
    route.fulfill({ body: PIXEL, contentType: "image/png" }),
  );
  // Der Container liefert die Testdaten selbst aus
  if (process.env.BASE_URL) return;
  await page.route("**/data/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^.*\/data\//, "");
    try {
      await route.fulfill({ body: await readFile(new URL(path, DATA)) });
    } catch {
      await route.fulfill({ status: 404 });
    }
  });
}

async function search(page: Page, query: string): Promise<void> {
  await page.getByRole("combobox", { name: "Station suchen" }).fill(query);
  await page.getByRole("button", { name: "Anzeigen", exact: true }).click();
}

let problems: string[];

test.beforeEach(async ({ page }) => {
  problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().includes("404"))
      problems.push(message.text());
  });
  await mockNetwork(page);
});

test.afterEach(() => {
  expect(problems, "Fehler in der Browserkonsole").toEqual([]);
});

test("zeigt nach der Stationssuche Diagramm und Wertetabelle", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator("#status")).toHaveText("Stationsdaten geladen.");
  await expect(page.locator("#data-date")).toHaveText("23. Dezember 2026");

  await search(page, "goldberg");
  await expect(page.getByRole("heading", { name: "Goldberg" })).toBeVisible();
  await expect(
    page.getByRole("img", { name: /Jahresdiagramm für Goldberg, 1987–2008/ }),
  ).toBeVisible();
  await expect(page.locator("#status")).toHaveText("Goldberg (01694): 6 Jahreswerte geladen.");

  await page.getByText("Werte als Tabelle anzeigen").click();
  await expect(page.getByRole("row", { name: "2006 9,5 °C k. A." })).toBeVisible();
});

test("lässt Stationen auf der Karte mit der Tastatur auswählen", async ({ page }) => {
  await page.goto("./#11/53.606/12.103");
  const marker = page.getByRole("button", { name: /^Goldberg \(01694\)/ });
  await marker.focus();
  await page.keyboard.press("Enter");
  await expect(marker).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("img", { name: /Goldberg/ })).toBeVisible();
});

test("erklärt fehlende Messdaten und unbekannte Stationen", async ({ page }) => {
  await page.goto("./");
  await search(page, "3");
  await expect(page.getByText("Keine Messdaten verfügbar", { exact: true })).toBeVisible();

  await search(page, "Atlantis");
  await expect(page.getByRole("combobox", { name: "Station suchen" })).toHaveJSProperty(
    "validity.customError",
    true,
  );
});

test("bleibt bedienbar, wenn eine Messdatei inzwischen ersetzt wurde", async ({ page }) => {
  await page.goto("./");
  await search(page, "Aach (00001)");
  await expect(page.getByText(/Bitte laden Sie die Seite neu/)).toBeVisible();
});

test("wartet beim ersten Start, bis der Datenkatalog bereitsteht", async ({ page }) => {
  await page.clock.install();
  let ready = false;
  await page.route("**/data/catalog.json", (route) =>
    ready ? route.fallback() : route.fulfill({ status: 404 }),
  );
  await page.goto("./");
  await expect(page.getByText("Daten werden vorbereitet")).toBeVisible();
  ready = true;
  await page.clock.fastForward(10_000);
  await expect(page.locator("#status")).toHaveText("Stationsdaten geladen.");
});

test("filtert Stationen ohne Messdaten", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("checkbox", { name: "Nur Stationen mit Messdaten" }).check();
  await expect(page.getByText("2 sichtbar · 2 von 3 mit Messdaten")).toBeVisible();
});

test("hält die Karte auf schmalen Bildschirmen frei", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("./");
  const filter = page.getByRole("checkbox", { name: "Nur Stationen mit Messdaten" });
  await filter.check();
  await expect(page.locator("#map").getByRole("checkbox")).toHaveCount(0);
  await page.getByRole("button", { name: "Standardansicht (Deutschland)" }).click({ trial: true });

  const input = await page.getByRole("combobox", { name: "Station suchen" }).boundingBox();
  const button = await page.getByRole("button", { name: "Anzeigen", exact: true }).boundingBox();
  expect(button?.y).toBe(input?.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  const scale = await page.locator(".leaflet-control-scale").boundingBox();
  const attribution = await page.locator(".leaflet-control-attribution").boundingBox();
  expect((scale?.y ?? 0) + (scale?.height ?? 0)).toBeLessThanOrEqual(attribution?.y ?? 0);
});

test("benennt Stationsgruppen und Ortssuche für Screenreader auf Deutsch", async ({ page }) => {
  await page.goto("./#2/51/9");
  const group = page.getByRole("button", {
    name: "Gruppe mit 3 Stationen vergrößern",
    exact: true,
  });
  await expect(group).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Ort oder Adresse", exact: true })).toBeVisible();

  await group.focus();
  await page.keyboard.press("Enter");
  await expect(group).toBeHidden();
});

test("zeigt die Kartenwerkzeuge in einheitlicher Breite und Flucht", async ({ page }) => {
  await page.goto("./");
  const boxes = await page
    .locator("#map .leaflet-top.leaflet-left .leaflet-control")
    .evaluateAll((controls) =>
      controls.map((control) => {
        const { left, width } = control.getBoundingClientRect();
        return { left, width };
      }),
    );
  expect(boxes).toHaveLength(3);
  expect(new Set(boxes.map(({ left, width }) => `${left}/${width}`)).size).toBe(1);

  const home = await page.locator(".leaflet-control-home").boundingBox();
  const search = await page.locator(".leaflet-control-geocoder").boundingBox();
  expect(search?.y).toBe(home?.y);
  expect(search?.height).toBe(home?.height);
});

test("hält lange Treffer der Ortssuche im Suchfeld", async ({ page }) => {
  await page.route("https://nominatim.openstreetmap.org/**", (route) =>
    route.fulfill({
      json: ["Rostock", "Rostock im sehr langen Landkreis"].map((name, index) => ({
        place_id: index,
        display_name: `${name}, Mecklenburg-Vorpommern, Deutschland`,
        lat: "54.09",
        lon: "12.10",
        boundingbox: ["54.0", "54.2", "12.0", "12.3"],
        address: {},
      })),
    }),
  );
  await page.goto("./");
  const control = page.locator(".leaflet-control-geocoder");
  const before = await control.boundingBox();
  await page.getByRole("combobox", { name: "Ort oder Adresse", exact: true }).fill("Rostock");
  await page.keyboard.press("Enter");
  await expect(control.getByRole("option")).toHaveCount(2);
  expect((await control.boundingBox())?.width).toBe(before?.width);
});

test("zeigt auf jedem Gerät genau eine Kartenlegende", async ({ page }) => {
  await page.goto("./");
  for (const width of [1280, 768, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByText("Kartenlegende").filter({ visible: true })).toHaveCount(1);
  }
});

test("bietet alle Kartenwerkzeuge an", async ({ page }) => {
  await page.goto("./");
  for (const name of ["Standardansicht (Deutschland)", "Vergrößern", "Vollbild anzeigen"]) {
    // trial prüft zusätzlich, dass kein anderes Element den Knopf verdeckt
    await page.getByRole("button", { name }).click({ trial: true });
  }
});

test("erfüllt die automatisch prüfbaren WCAG-2.2-AA-Kriterien", async ({ page }) => {
  await page.goto("./");
  await search(page, "Goldberg");
  await page.getByText("Werte als Tabelle anzeigen").click();
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    violations.map(({ id, nodes }) => ({
      id,
      targets: nodes.map((node) => node.target.join(" ")),
    })),
  ).toEqual([]);
});
