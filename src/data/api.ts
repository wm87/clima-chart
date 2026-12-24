import {
  CATALOG_URL,
  HISTORY_URL,
  MEASUREMENTS_URL,
  PLACE_SEARCH_URL,
  REQUEST_TIMEOUT_MS,
} from "../config.ts";
import { isOutdated, parseCatalog, type Catalog, type Station } from "../domain/catalog.ts";
import type { Position } from "../domain/geo.ts";
import { parseHistory, type StationHistory } from "../domain/history.ts";
import { parseSeries, type YearRecord } from "../domain/series.ts";

export class NotFoundError extends Error {}
/** Der Updater stellt die Daten gerade erst bereit. */
export class NotReadyError extends Error {}

export interface Place extends Position {
  name: string;
}

async function request(url: string, init: RequestInit = {}): Promise<Response> {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  const response = await fetch(url, { ...init, signal });
  if (response.status === 404) throw new NotFoundError(`${url} wurde nicht gefunden`);
  if (!response.ok) throw new Error(`Der Server antwortet mit HTTP ${response.status}`);
  return response;
}

export async function loadCatalog(): Promise<Catalog> {
  try {
    const catalog: unknown = await (await request(CATALOG_URL, { cache: "no-cache" })).json();
    if (isOutdated(catalog)) throw new NotReadyError();
    return parseCatalog(catalog);
  } catch (error) {
    throw error instanceof NotFoundError ? new NotReadyError() : error;
  }
}

/** Jährliche Abweichungen aller Stationen für die Zeitreise. */
export async function loadHistory(stations: readonly Station[]): Promise<StationHistory[]> {
  const response = await request(HISTORY_URL, { cache: "no-cache" });
  return parseHistory(await response.json(), stations);
}

export async function loadSeries(file: string, signal: AbortSignal): Promise<YearRecord[]> {
  const response = await request(MEASUREMENTS_URL + encodeURIComponent(file), { signal });
  return parseSeries(await response.text());
}

/** Sucht einen Ort in Deutschland über Nominatim, den Suchdienst von OpenStreetMap. */
export async function findPlace(query: string, signal: AbortSignal): Promise<Place | null> {
  const parameters = new URLSearchParams({
    q: query,
    format: "jsonv2",
    countrycodes: "de",
    "accept-language": "de",
    limit: "1",
  });
  const response = await request(`${PLACE_SEARCH_URL}?${parameters.toString()}`, { signal });
  const results = (await response.json()) as { name?: string; lat: string; lon: string }[];
  const [first] = results;
  if (!first) return null;
  return { name: first.name ?? query, lat: Number(first.lat), lon: Number(first.lon) };
}
