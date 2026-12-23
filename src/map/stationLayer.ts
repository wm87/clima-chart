import L from "leaflet";
import type { Station } from "../domain/catalog.ts";
import { formatCount, formatPeriod } from "../ui/format.ts";
import type { StationCounts } from "../ui/stationFilter.ts";
import { createClusterGroup, type Cluster } from "./clusterGroup.ts";

const FOCUS_ZOOM = 10;

function clusterIcon(cluster: Cluster): L.DivIcon {
  const count = cluster.getChildCount();
  const size = count < 10 ? "small" : count < 100 ? "medium" : "large";
  return L.divIcon({
    className: `marker-cluster marker-cluster-${size}`,
    html: `<div><span>${formatCount(count)}</span></div>`,
    iconSize: [40, 40],
  });
}

function stationIcon(state: "available" | "missing" | "selected"): L.DivIcon {
  const size = state === "selected" ? 26 : 24;
  return L.divIcon({
    className: "station-pin-icon",
    html: `<span class="station-pin station-pin--${state}"></span>`,
    iconSize: [size, size],
    tooltipAnchor: [0, -size / 2],
  });
}

function describeStation(station: Station): string {
  const data = station.period ? `Messungen ${formatPeriod(station.period)}` : "keine Messdaten";
  return [station.name, station.state, data].join(" · ");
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
    this.#pin.setIcon(stationIcon("selected")).setLatLng([station.lat, station.lon]);
    this.#pin.addTo(this.#map);
  }

  /** Holt eine Station in den sichtbaren Kartenausschnitt. */
  reveal(station: Station): void {
    const zoom = Math.max(this.#map.getZoom(), FOCUS_ZOOM);
    this.#map.setView([station.lat, station.lon], zoom);
  }

  #createMarker(station: Station): L.Marker {
    const marker = L.marker([station.lat, station.lon], {
      icon: stationIcon(station.file ? "available" : "missing"),
    });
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
