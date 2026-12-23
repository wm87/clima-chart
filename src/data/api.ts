import { CATALOG_URL, MEASUREMENTS_URL, REQUEST_TIMEOUT_MS } from "../config.ts";
import { parseCatalog, type Catalog } from "../domain/catalog.ts";
import { parseSeries, type YearRecord } from "../domain/series.ts";

export class NotFoundError extends Error {}

async function request(url: string, init: RequestInit = {}): Promise<Response> {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  const response = await fetch(url, { ...init, signal });
  if (response.status === 404) throw new NotFoundError(`${url} wurde nicht gefunden`);
  if (!response.ok) throw new Error(`Der Server antwortet mit HTTP ${response.status}`);
  return response;
}

export async function loadCatalog(): Promise<Catalog> {
  const response = await request(CATALOG_URL, { cache: "no-cache" });
  return parseCatalog(await response.json());
}

export async function loadSeries(file: string, signal: AbortSignal): Promise<YearRecord[]> {
  const response = await request(MEASUREMENTS_URL + encodeURIComponent(file), { signal });
  return parseSeries(await response.text());
}
