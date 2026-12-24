import { expect, test } from "@playwright/test";

test.skip(!process.env.BASE_URL, "Header setzt nur der Nginx-Container");

const CACHING = [
  ["/", "no-cache"],
  ["/data/catalog.json", "no-cache"],
  ["/data/history.json", "no-cache"],
  ["/images/favicon.svg", "public, max-age=86400"],
] as const;

for (const [path, cacheControl] of CACHING) {
  test(`liefert Sicherheits- und Cache-Header für ${path}`, async ({ request }) => {
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    const headers = response.headers();
    expect(headers["cache-control"]).toBe(cacheControl);
    expect(headers["content-security-policy"]).toContain("default-src 'none'");
    expect(headers["x-content-type-options"]).toBe("nosniff");
  });
}

test("liefert Skripte dauerhaft cachebar und mit Sicherheits-Headern", async ({ request }) => {
  const html = await (await request.get("/")).text();
  const script = /src="\.(\/assets\/[^"]+\.js)"/.exec(html)?.[1] ?? "";
  const headers = (await request.get(script)).headers();
  expect(headers["cache-control"]).toContain("immutable");
  expect(headers["x-content-type-options"]).toBe("nosniff");
});

test("listet keine Verzeichnisse auf", async ({ request }) => {
  expect((await request.get("/data/measurements/")).status()).toBe(403);
});
