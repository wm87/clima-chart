import L from "leaflet";
import { stationLabel, type Station } from "../domain/catalog.ts";
import { formatCount, formatElevation } from "../ui/format.ts";
import { createClusterGroup, type Cluster } from "./clusterGroup.ts";
import { FilterControl } from "./controls.ts";

const FOCUS_ZOOM = 11;

function clusterIcon(cluster: Cluster): L.DivIcon {
  const count = cluster.getChildCount();
  const size = count < 10 ? "small" : count < 100 ? "medium" : "large";
  return L.divIcon({
    className: `marker-cluster marker-cluster-${size}`,
    html:
      `<div><span aria-hidden="true">${formatCount(count)}</span>` +
      `<span class="visually-hidden">Gruppe mit ${formatCount(count)} Stationen vergrößern</span></div>`,
    iconSize: [40, 40],
  });
}

function stationIcon(station: Station, selected: boolean): L.DivIcon {
  const state = selected ? "selected" : station.file ? "available" : "missing";
  const size = selected ? 18 : 13;
  return L.divIcon({
    className: "station-pin-icon",
    html: `<span class="station-pin station-pin--${state}"></span>`,
    iconSize: [size, size],
    tooltipAnchor: [0, -size / 2],
  });
}

function describeStation(station: Station): string {
  const data = station.file ? "Messdaten verfügbar" : "keine Messdaten";
  return [stationLabel(station), station.state, formatElevation(station), data].join(" · ");
}

export class StationLayer {
  readonly #map: L.Map;
  readonly #cluster = createClusterGroup({
    chunkedLoading: true,
    maxClusterRadius: 50,
    iconCreateFunction: clusterIcon,
  });
  readonly #markers = new Map<string, L.Marker>();
  readonly #filter: FilterControl;
  readonly #onSelect: (station: Station) => void;
  #stations: readonly Station[] = [];
  #selected: Station | null = null;
  #onlyWithData = false;

  constructor(map: L.Map, filterArea: HTMLElement, onSelect: (station: Station) => void) {
    this.#map = map;
    this.#onSelect = onSelect;
    map.addLayer(this.#cluster);
    this.#filter = new FilterControl((onlyWithData) => {
      this.#onlyWithData = onlyWithData;
      this.#showMarkers();
    });
    this.#filter.place(map, filterArea);
  }

  setStations(stations: readonly Station[]): void {
    this.#stations = stations;
    this.#markers.clear();
    for (const station of stations) this.#markers.set(station.id, this.#createMarker(station));
    this.#showMarkers();
  }

  /** Hebt eine Station hervor, ohne den Kartenausschnitt zu ändern. */
  highlight(station: Station): void {
    const previous = this.#selected;
    this.#selected = station;
    if (previous) this.#refresh(previous);
    this.#refresh(station);
  }

  /** Holt eine Station in den sichtbaren Kartenausschnitt. */
  reveal(station: Station): void {
    const zoom = Math.max(this.#map.getZoom(), FOCUS_ZOOM);
    this.#map.setView([station.lat, station.lon], zoom);
  }

  #createMarker(station: Station): L.Marker {
    const description = describeStation(station);
    const marker = L.marker([station.lat, station.lon], { icon: stationIcon(station, false) });
    const tooltip = document.createElement("span");
    tooltip.textContent = description;
    marker.bindTooltip(tooltip, { direction: "top" });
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

  #refresh(station: Station): void {
    this.#markers.get(station.id)?.setIcon(stationIcon(station, station === this.#selected));
    this.#updateAccessibility(station);
  }

  #updateAccessibility(station: Station): void {
    const element = this.#markers.get(station.id)?.getElement();
    element?.setAttribute("aria-label", describeStation(station));
    element?.setAttribute("aria-pressed", String(station === this.#selected));
  }

  #showMarkers(): void {
    const withData = this.#stations.filter((station) => station.file !== null);
    const visible = this.#onlyWithData ? withData : this.#stations;
    this.#cluster.clearLayers();
    this.#cluster.addLayers(visible.flatMap((station) => this.#markers.get(station.id) ?? []));
    this.#filter.setCounts({
      total: this.#stations.length,
      withData: withData.length,
      visible: visible.length,
    });
  }
}
