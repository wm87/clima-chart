import type { Station } from "./catalog.ts";

export interface Position {
  lat: number;
  lon: number;
}

export interface Nearby {
  station: Station;
  kilometers: number;
}

const EARTH_RADIUS_KM = 6371;

function radians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Entfernung auf der Erdoberfläche nach der Haversine-Formel. */
export function distanceKm(a: Position, b: Position): number {
  const sinLat = Math.sin(radians(b.lat - a.lat) / 2);
  const sinLon = Math.sin(radians(b.lon - a.lon) / 2);
  const h = sinLat ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * sinLon ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

export function nearestStation(stations: readonly Station[], position: Position): Nearby | null {
  let nearest: Nearby | null = null;
  for (const station of stations) {
    const kilometers = distanceKm(position, station);
    if (!nearest || kilometers < nearest.kilometers) nearest = { station, kilometers };
  }
  return nearest;
}

/** Nächste Station, deren Messreihe einen Vergleich mit der Referenzperiode erlaubt. */
export function nearestComparable(stations: readonly Station[], position: Position): Nearby | null {
  return nearestStation(
    stations.filter(({ warming }) => warming !== null),
    position,
  );
}
