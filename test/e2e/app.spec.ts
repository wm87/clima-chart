import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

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
  await page.route("https://nominatim.openstreetmap.org/**", (route) => {
    const query = new URL(route.request().url()).searchParams.get("q");
    const places: Record<string, { name: string; lat: string; lon: string }> = {
      Rostock: { name: "Rostock", lat: "54.0887", lon: "12.1405" },
      Aachen: { name: "Aachen", lat: "50.7763", lon: "6.0839" },
    };
    const place = places[query ?? ""];
    const found = place ? [place] : [];
    return route.fulfill({ json: found });
  });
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
  await page.getByRole("combobox", { name: "Ort, Postleitzahl oder Station" }).fill(query);
  await page.getByRole("button", { name: "Anzeigen", exact: true }).click();
}

/** Das Modell legt seine Auflösung fest, sobald es gezeichnet wird. */
async function waitForModel(page: Page): Promise<Locator> {
  const canvas = page.locator("#scene-canvas");
  await expect(canvas).toHaveAttribute("width", /\d+/, { timeout: 15_000 });
  return canvas;
}

const stationName = (page: Page) => page.locator("#station-name");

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

test("zeigt die Erwärmung in Deutschland auf den ersten Blick", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator("#national-warming")).toHaveText(
    /1,9\s°C wärmer\s+war es in Deutschland 2016\S*2025 im Mittel als 1961\S*1990\./,
  );
  const stripes = page.getByRole("slider", { name: /Klimastreifen Deutschland, Jahr/ });
  await stripes.focus();
  await page.keyboard.press("Home");
  await expect(stripes).toHaveAttribute("aria-valuetext", /1951: 0,5\s°C kälter als 1961\S*1990/);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(stripes).toHaveAttribute("aria-valuetext", /1953: 0,5\s°C wärmer als 1961\S*1990/);
});

test("reist auf Knopfdruck durch die Jahre und lässt sich anhalten", async ({ page }) => {
  await page.goto("./");
  const hero = page.locator("#hero");
  await expect(hero).toHaveAttribute("data-view", "today");
  await page.getByRole("button", { name: "Zeitreise abspielen" }).click();
  await expect(page.locator("#journey-note")).toHaveText(
    /1951: 0,5\s°C kälter\s+Hier beginnt die Zeitreise, mit 2 Stationen/,
  );
  await expect(page.locator("#journey-year")).not.toHaveText("1951");
  await page.getByRole("button", { name: "Anhalten" }).click();
  const year = await page.locator("#journey-year").textContent();
  await page.waitForTimeout(500);
  await expect(page.locator("#journey-year")).toHaveText(year ?? "");

  const stripes = page.getByRole("slider", { name: /Klimastreifen Deutschland, Jahr/ });
  await stripes.press("End");
  await expect(page.locator("#journey-note")).toHaveText(/2025: 1,9\s°C wärmer/);
  await page.getByRole("button", { name: "Zeitreise abspielen" }).click();
  await expect(page.locator("#journey-year")).toHaveText("1951");
});

test("spielt die Zeitreise mit Klang ab", async ({ page }) => {
  await page.goto("./");
  const sound = page.getByRole("button", { name: "Mit Klang" });
  await sound.click();
  await expect(sound).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Anhalten" })).toBeVisible();
  await sound.click();
  await expect(sound).toHaveAttribute("aria-pressed", "false");
});

test("öffnet eine Station mit einem Klick auf das Modell", async ({ page }) => {
  await page.goto("./");
  const model = await waitForModel(page);
  await expect(stationName(page)).toHaveText("Hohenpeißenberg");
  // Oberes Drittel des Modells: Dort ist Goldberg die nächste Station
  const box = await model.boundingBox();
  await model.click({
    position: { x: (box?.width ?? 0) * 0.52, y: (box?.height ?? 0) * 0.3 },
  });
  await expect(stationName(page)).toHaveText("Goldberg");
  await expect(stationName(page)).toBeInViewport();
  await expect(page.locator("#scene-pin")).toHaveText(/Goldberg: 2,0\s°C wärmer/);
});

test("bleibt ohne WebGL vollständig benutzbar", async ({ page }) => {
  await page.addInitScript(() => {
    // Der Browser meldet jede WebGL-Anfrage als nicht unterstützt
    Reflect.deleteProperty(window, "WebGL2RenderingContext");
  });
  await page.goto("./");
  await expect(page.locator("#scene")).toBeHidden();
  await page.getByRole("button", { name: "Zeitreise abspielen" }).click();
  await expect(page.locator("#journey-note")).toHaveText(/1951: 0,5\s°C kälter/);
  await search(page, "goldberg");
  await expect(stationName(page)).toHaveText("Goldberg");
});

test("zeigt Klimastreifen und Zeitreise auch ohne die Daten für das Modell", async ({ page }) => {
  await page.route("**/data/history.json", (route) => route.fulfill({ status: 404 }));
  await page.goto("./");
  await expect(page.locator("#scene")).toBeHidden();
  const stripes = page.getByRole("slider", { name: /Klimastreifen Deutschland, Jahr/ });
  await stripes.press("Home");
  await expect(page.locator("#journey-note")).toHaveText(
    /1951: 0,5\s°C kälter\s+Hier beginnt die Zeitreise\s*$/,
  );
});

test("ordnet ein Leben in die Erwärmung ein", async ({ page }) => {
  await page.goto("./");
  const year = page.getByRole("spinbutton", { name: "Ihr Geburtsjahr" });
  await expect(year).toHaveValue("1985");
  await expect(page.locator(".life-statement")).toHaveText(
    /1,7\s°C wärmer\s+ist es in Deutschland seit Ihrer Kindheit geworden: 2016\S*2025 im Mittel gegenüber 1985\S*1994\./,
  );
  await expect(page.locator("#life-facts")).toContainText("37 von 41");
  await expect(page.locator("#life-facts")).toContainText("da wurden Sie 5");

  await year.fill("2012");
  await expect(page.locator(".life-statement")).toHaveText(
    /Kein einziges\s+Ihrer Lebensjahre war so kühl wie das Mittel 1961\S*1990\./,
  );
  await page.getByRole("button", { name: "Ein Jahr später" }).click();
  await expect(year).toHaveValue("2013");
  await year.fill("1700");
  await year.blur();
  await expect(year).toHaveValue("1951");

  await page.getByRole("slider", { name: /Geburtsjahr auswählen/ }).press("ArrowRight");
  await expect(year).toHaveValue("1952");
});

test.describe("mit Bewegung", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });

  test("startet die Zeitreise von selbst und bietet das Anhalten an", async ({ page }) => {
    await page.goto("./");
    await page.getByRole("button", { name: "Anhalten" }).click({ timeout: 15_000 });
    await expect(page.locator("#hero")).toHaveAttribute("data-view", "year");
    await expect(page.getByRole("button", { name: "Zeitreise abspielen" })).toBeVisible();
  });

  test("fährt bei einer Suche erst an den Ort heran", async ({ page }) => {
    await page.goto("./");
    await waitForModel(page);
    await search(page, "goldberg");
    await expect(page.locator("#scene-pin")).toHaveText(/Goldberg: 2,0\s°C wärmer/);
    await expect(stationName(page)).toHaveText("Goldberg");
    await expect(stationName(page)).toBeInViewport();
  });
});

test("richtet die Klimastreifen am übrigen Inhalt aus", async ({ page }) => {
  for (const width of [1680, 820, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("./");
    const stripes = await page.locator("#national-stripes .stripes-plot svg").boundingBox();
    const content = await page.locator("#stationen").boundingBox();
    expect(stripes?.x).toBe(content?.x);
    expect(stripes?.width).toBe(content?.width);
  }
});

test("ist ohne Eingabe schon mit einer Station gefüllt", async ({ page }) => {
  await page.goto("./");
  await expect(stationName(page)).toHaveText("Hohenpeißenberg");
  await expect(page.locator("#station-difference")).toHaveText(/2,0\s°C wärmer/);
  await expect(page.locator("#station-records > div")).toHaveCount(4);
  await expect(page.getByRole("img", { name: /Temperaturverlauf für Hohenpei/ })).toBeVisible();
  await expect(page.locator("#data-date")).toHaveText("23. Dezember 2026");
});

test("findet Stationen über ihren Namen und zeigt alle Werte", async ({ page }) => {
  await page.goto("./");
  await search(page, "goldberg");
  await expect(stationName(page)).toHaveText("Goldberg");
  await expect(stationName(page)).toBeInViewport();
  await expect(page).toHaveURL(/station=01694/);

  await page.getByText("Werte als Tabelle").click();
  await expect(page.getByRole("row", { name: /^2025 10,4\s°C 660\s?mm$/ })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Messlücken verbinden" })).toBeVisible();
});

test("führt von einem Ort zur nächsten vergleichbaren Station", async ({ page }) => {
  await page.goto("./");
  await search(page, "Rostock");
  await expect(stationName(page)).toHaveText("Goldberg");
  await expect(page.locator("#search-message")).toHaveText(
    /Nächste Station mit langer Messreihe zu Rostock: Goldberg, 54\s?km entfernt\./,
  );

  await expect(page.locator("#station-context")).toHaveText(
    /Nächste Station zu Rostock, 54\s?km entfernt/,
  );

  await expect(stationName(page)).toBeInViewport({ ratio: 1 });

  // Aachen hat eine gleichnamige Station, aber ohne Messdaten
  await search(page, "Aachen");
  await expect(page.locator("#search-message")).toHaveText(/zu Aachen: Hohenpeißenberg/);

  await search(page, "Atlantis");
  await expect(page.locator("#search-message")).toHaveText(
    "„Atlantis“ wurde in Deutschland nicht gefunden.",
  );
  await expect(page.getByRole("button", { name: "Anzeigen", exact: true })).toBeEnabled();
});

test("nutzt auf Wunsch den eigenen Standort", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 53.6, longitude: 12.1 });
  await page.goto("./");
  await page.getByRole("button", { name: "In meiner Nähe" }).click();
  await expect(page.locator("#search-message")).toHaveText(
    /zu Ihrem Standort: Goldberg, weniger als 1\s?km entfernt/,
  );
});

test("zeigt die gewählte Station auch in der Übersichtskarte", async ({ page }) => {
  await page.goto("./");
  const pin = page.locator("#map .station-pin--selected");
  await expect(pin).toHaveCount(1);
  await page.locator("#map").scrollIntoViewIfNeeded();
  await expect(pin).toBeInViewport();
});

test("öffnet geteilte Stationslinks", async ({ page }) => {
  await page.goto("./?station=01694");
  await expect(stationName(page)).toHaveText("Goldberg");
  await expect(page).toHaveURL(/#10\/53\.606/);
});

test("lädt die Werte als CSV herunter", async ({ page }) => {
  await page.goto("./");
  await expect(stationName(page)).toHaveText("Hohenpeißenberg");
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Als CSV herunterladen" }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe("klimachart-02290.csv");
  const content = await readFile(await download.path(), "utf8");
  expect(content).toContain("Jahr;Temperatur in °C;Niederschlag in mm\r\n1951;6,8;");
});

test("lässt Stationen auf der Karte mit der Tastatur auswählen", async ({ page }) => {
  await page.goto("./#11/53.606/12.103");
  const marker = page.getByRole("button", { name: /^Goldberg · / });
  await marker.focus();
  await page.keyboard.press("Enter");
  await expect(marker).toHaveAttribute("aria-pressed", "true");
  await expect(stationName(page)).toHaveText("Goldberg");
});

test("erklärt fehlende Messdaten", async ({ page }) => {
  await page.goto("./#11/50.7827/6.0941");
  const marker = page.getByRole("button", { name: /^Aachen · / });
  await expect(marker).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Auch Stationen ohne Messdaten" }).check();
  await marker.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#station-insight")).toHaveText(
    "Für diese Station bietet der DWD keine Jahreswerte an.",
  );
});

test("bleibt bedienbar, wenn eine Messdatei inzwischen ersetzt wurde", async ({ page }) => {
  await page.goto("./");
  await search(page, "Aach (00001)");
  await expect(page.locator("#station-insight")).toHaveText(/Bitte laden Sie die Seite neu/);
});

for (const [occasion, response] of [
  ["beim ersten Start", { status: 404 }],
  ["nach einem Versionswechsel", { json: { version: 1, stations: [] } }],
] as const) {
  test(`wartet ${occasion}, bis der Updater die Daten bereitstellt`, async ({ page }) => {
    await page.clock.install();
    let ready = false;
    await page.route("**/data/catalog.json", (route) =>
      ready ? route.fallback() : route.fulfill(response),
    );
    await page.goto("./");
    await expect(page.locator("#chart-station")).toHaveText("Daten werden vorbereitet");
    ready = true;
    await page.clock.fastForward(10_000);
    await expect(stationName(page)).toHaveText("Hohenpeißenberg");
  });
}

test("benennt Stationsgruppen für Screenreader und öffnet sie mit der Tastatur", async ({
  page,
}) => {
  await page.goto("./#2/51/9");
  const group = page.getByRole("button", {
    name: "Gruppe mit 3 Stationen vergrößern",
    exact: true,
  });
  await group.focus();
  await page.keyboard.press("Enter");
  await expect(group).toBeHidden();
});

test("zeigt einheitliche und unverdeckte Kartenwerkzeuge", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("./");
  // Breite Schrift, weil andere Systeme andere Schriftarten verwenden
  await page.locator("html").evaluate((root) => {
    root.style.fontFamily = "Verdana, 'DejaVu Sans', sans-serif";
  });
  await expect(stationName(page)).toHaveText("Hohenpeißenberg");
  for (const name of ["Standardansicht (Deutschland)", "Vergrößern", "Vollbild anzeigen"]) {
    await page.getByRole("button", { name, exact: true }).click({ trial: true });
  }
  const boxes = await page
    .locator("#map .leaflet-top.leaflet-left .leaflet-control")
    .evaluateAll((controls) =>
      controls.map((control) => {
        const { left, width } = control.getBoundingClientRect();
        return `${left}/${width}`;
      }),
    );
  expect(boxes).toHaveLength(3);
  expect(new Set(boxes).size).toBe(1);

  const scale = await page.locator(".leaflet-control-scale").boundingBox();
  const attribution = await page.locator(".leaflet-control-attribution").boundingBox();
  expect((scale?.y ?? 0) + (scale?.height ?? 0)).toBeLessThanOrEqual(attribution?.y ?? 0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("erfüllt die automatisch prüfbaren WCAG-2.2-AA-Kriterien", async ({ page }) => {
  await page.goto("./");
  await expect(stationName(page)).toHaveText("Hohenpeißenberg");
  await page.getByText("Werte als Tabelle").click();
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
