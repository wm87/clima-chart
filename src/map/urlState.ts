import type { Map as LeafletMap } from "leaflet";
import { MAP_MAX_ZOOM } from "../config.ts";

const STATION_PARAMETER = "station";

export function stationFromUrl(search: string): string | null {
  const id = new URLSearchParams(search).get(STATION_PARAMETER);
  return id !== null && /^\d{5}$/.test(id) ? id : null;
}

/** Macht die gewählte Station über die Adresszeile teilbar. */
export function writeStationToUrl(id: string): void {
  const url = new URL(location.href);
  url.searchParams.set(STATION_PARAMETER, id);
  history.replaceState(history.state, "", url);
}

export interface MapView {
  zoom: number;
  lat: number;
  lng: number;
}

/** Liest einen Kartenausschnitt im Format `#Zoom/Breite/Länge`. */
export function parseHash(hash: string): MapView | null {
  const parts = hash.replace(/^#/, "").split("/");
  if (parts.length !== 3 || parts.some((part) => part.trim() === "")) return null;
  const [zoom = NaN, lat = NaN, lng = NaN] = parts.map(Number);
  const valid =
    Number.isInteger(zoom) &&
    zoom >= 0 &&
    zoom <= MAP_MAX_ZOOM &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180;
  return valid ? { zoom, lat, lng } : null;
}

export function formatHash({ zoom, lat, lng }: MapView): string {
  const digits = Math.max(0, Math.ceil(Math.log2(Math.max(zoom, 1))));
  return `#${zoom}/${lat.toFixed(digits)}/${lng.toFixed(digits)}`;
}

/** Hält den Kartenausschnitt in der Adresszeile, damit Links ihn wiederherstellen. */
export function syncMapWithUrl(map: LeafletMap): void {
  const applyHash = () => {
    const view = parseHash(location.hash);
    if (view) map.setView([view.lat, view.lng], view.zoom);
  };
  applyHash();
  map.on("moveend", () => {
    const { lat, lng } = map.getCenter().wrap();
    history.replaceState(history.state, "", formatHash({ zoom: map.getZoom(), lat, lng }));
  });
  addEventListener("hashchange", applyHash);
}
