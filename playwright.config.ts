import { defineConfig, devices } from "@playwright/test";

/**
 * Ohne BASE_URL laufen die Tests gegen einen lokalen Build in einem Unterverzeichnis, wie auf
 * GitHub Pages. In der CI zeigt BASE_URL zusätzlich auf den Nginx-Container, um Header zu prüfen.
 */
const baseURL = process.env.BASE_URL;
const PREVIEW_URL = "http://127.0.0.1:4173/clima-chart/";

export default defineConfig({
  testDir: "test/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: baseURL ?? PREVIEW_URL,
    trace: "retain-on-failure",
    // Bewegung prüfen eigene Tests, alle anderen laufen ohne Wartezeiten
    contextOptions: { reducedMotion: "reduce" },
    // Rechner ohne Grafikkarte zeichnen das Modell mit dem Prozessor
    launchOptions: { args: ["--enable-unsafe-swiftshader"] },
    // PLAYWRIGHT_CHANNEL=msedge oder chrome nutzt einen installierten Browser
    ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}),
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobil", use: { ...devices["Pixel 7"] } },
  ],
  ...(baseURL
    ? {}
    : {
        webServer: {
          command:
            "npm run build && npm run preview -- --base /clima-chart/ --port 4173 --strictPort",
          url: PREVIEW_URL,
          reuseExistingServer: false,
        },
      }),
});
