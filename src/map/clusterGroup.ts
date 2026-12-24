import type L from "leaflet";
import { MarkerClusterGroup } from "leaflet.markercluster";

export interface ClusterGroup extends L.FeatureGroup {
  addLayers(layers: L.Layer[]): this;
}

export interface Cluster {
  getChildCount(): number;
  getAllChildMarkers(): L.Marker[];
}

interface ClusterGroupOptions {
  chunkedLoading: boolean;
  maxClusterRadius: number;
  iconCreateFunction: (cluster: Cluster) => L.DivIcon;
  /** Name der Gruppe für Screenreader */
  clusterLabel: (cluster: Cluster) => string;
}

/** Die Typen des Plugins setzen Leaflet 2 voraus, zur Laufzeit unterstützt es auch Leaflet 1.9. */
export function createClusterGroup(options: ClusterGroupOptions): ClusterGroup {
  return new MarkerClusterGroup(options) as unknown as ClusterGroup;
}
