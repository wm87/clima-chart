import { defineConfig, devices } from "@playwright/test";

/** In der CI zeigt BASE_URL auf den Nginx-Container, damit auch CSP und Header geprüft werden. */
const baseURL = process.env.BASE_URL;

export default defineConfig({
  testDir: "test/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: baseURL ?? "http://127.0.0.1:4173",
    trace: "retain-on-failure",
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
          command: "npm run build && npm run preview -- --port 4173 --strictPort",
          url: "http://127.0.0.1:4173",
          reuseExistingServer: false,
        },
      }),
});
