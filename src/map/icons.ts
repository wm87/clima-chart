/** Liniensymbole der Kartenwerkzeuge; Größe und Farbe legt style.css fest. */
function icon(path: string, className = ""): string {
  return `<svg class="map-icon ${className}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${path}" /></svg>`;
}

export const HOME_ICON = icon("m4 11 8-7 8 7M6 9.5V20h12V9.5M10 20v-6h4v6");
export const ZOOM_IN_ICON = icon("M12 5v14M5 12h14");
export const ZOOM_OUT_ICON = icon("M5 12h14");
export const FULLSCREEN_ICONS =
  icon("M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5", "map-icon--enter") +
  icon("M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5", "map-icon--exit");
