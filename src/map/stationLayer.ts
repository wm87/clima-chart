import L from "leaflet";
import type { Station } from "../domain/catalog.ts";
import { describeDifference, formatCount, formatPeriod } from "../ui/format.ts";
import type { StationCounts } from "../ui/stationFilter.ts";
import { stripeColor } from "../ui/stripes.ts";
import { createClusterGroup, type Cluster } from "./clusterGroup.ts";

const FOCUS_ZOOM = 10;

/** Marker, der weiß, wie stark sich seine Station erwärmt hat. */
type StationMarker = L.Marker & { warming: number | null };

function mean(values: readonly number[]): number | null {
  return values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

/** Der Ring einer Gruppe zeigt die mittlere Erwärmung ihrer Stationen. */
function clusterIcon(cluster: Cluster): L.DivIcon {
  const count = cluster.getChildCount();
  const markers = cluster.getAllChildMarkers() as StationMarker[];
  const warming = mean(markers.flatMap((marker) => marker.warming ?? []));
  const badge = document.createElement("span");
  badge.className = "station-group";
  badge.textContent = formatCount(count);
  if (warming !== null) badge.style.borderColor = stripeColor(warming);
  const size = count < 10 ? 34 : count < 100 ? 40 : 48;
  return L.divIcon({ className: "station-group-icon", html: badge, iconSize: [size, size] });
}

function stationIcon(station: Station, selected = false): L.DivIcon {
  const pin = document.createElement("span");
  pin.className = "station-pin";
  if (selected) pin.classList.add("station-pin--selected");
  if (station.file === null) pin.classList.add("station-pin--missing");
  if (station.warming !== null) {
    pin.classList.add("station-pin--comparable");
    pin.style.backgroundColor = stripeColor(station.warming);
  }
  const size = selected ? 30 : 24;
  return L.divIcon({
    className: "station-pin-icon",
    html: pin,
    iconSize: [size, size],
    tooltipAnchor: [0, -size / 2],
  });
}

function describeStation(station: Station): string {
  const data = station.period ? `Messungen ${formatPeriod(station.period)}` : "keine Messdaten";
  const warming = station.warming === null ? [] : [describeDifference(station.warming)];
  return [station.name, station.state, ...warming, data].join(" · ");
}

export class StationLayer {
  readonly #map: L.Map;
  readonly #cluster = createClusterGroup({
    chunkedLoading: true,
    maxClusterRadius: 50,
    iconCreateFunction: clusterIcon,
    clusterLabel: (cluster) =>
      `Gruppe mit ${formatCount(cluster.getChildCount())} Stationen vergrößern`,
  });
  readonly #markers = new Map<string, L.Marker>();
  /** Liegt über den Gruppen, damit die gewählte Station auf jeder Zoomstufe sichtbar ist. */
  readonly #pin = L.marker([0, 0], { interactive: false, keyboard: false, zIndexOffset: 10_000 });
  readonly #onSelect: (station: Station) => void;
  #stations: readonly Station[] = [];
  #selected: Station | null = null;
  #includeMissing = false;

  constructor(map: L.Map, onSelect: (station: Station) => void) {
    this.#map = map;
    this.#onSelect = onSelect;
    map.addLayer(this.#cluster);
  }

  setStations(stations: readonly Station[]): StationCounts {
    this.#stations = stations;
    this.#markers.clear();
    for (const station of stations) this.#markers.set(station.id, this.#createMarker(station));
    return this.#showMarkers();
  }

  includeMissing(include: boolean): void {
    this.#includeMissing = include;
    this.#showMarkers();
  }

  /** Hebt eine Station hervor, ohne den Kartenausschnitt zu ändern. */
  highlight(station: Station): void {
    const previous = this.#selected;
    this.#selected = station;
    if (previous) this.#updateAccessibility(previous);
    this.#updateAccessibility(station);
    this.#pin.setIcon(stationIcon(station, true)).setLatLng([station.lat, station.lon]);
    this.#pin.addTo(this.#map);
  }

  /** Holt eine Station in den sichtbaren Kartenausschnitt. */
  reveal(station: Station): void {
    const zoom = Math.max(this.#map.getZoom(), FOCUS_ZOOM);
    this.#map.setView([station.lat, station.lon], zoom);
  }

  #createMarker(station: Station): L.Marker {
    const marker = Object.assign(
      L.marker([station.lat, station.lon], { icon: stationIcon(station) }),
      { warming: station.warming },
    );
    marker.bindTooltip(
      () => {
        const tooltip = document.createElement("span");
        tooltip.textContent = describeStation(station);
        return tooltip;
      },
      { direction: "top" },
    );
    marker.on("add", () => {
      this.#updateAccessibility(station);
    });
    marker.on("click", () => {
      this.#onSelect(station);
    });
    marker.on("keydown", ({ originalEvent }: L.LeafletKeyboardEvent) => {
      if (originalEvent.key !== "Enter" && originalEvent.key !== " ") return;
      originalEvent.preventDefault();
      this.#onSelect(station);
    });
    return marker;
  }

  #updateAccessibility(station: Station): void {
    const element = this.#markers.get(station.id)?.getElement();
    element?.setAttribute("aria-label", describeStation(station));
    element?.setAttribute("aria-pressed", String(station === this.#selected));
  }

  #showMarkers(): StationCounts {
    const withData = this.#stations.filter((station) => station.file !== null);
    const visible = this.#includeMissing ? this.#stations : withData;
    this.#cluster.clearLayers();
    this.#cluster.addLayers(visible.flatMap((station) => this.#markers.get(station.id) ?? []));
    return { total: this.#stations.length, withData: withData.length };
  }
}
