const MAX_MAP_ZOOM = 19;
const DEFAULT_CENTER = [51.124, 8.965];
const DEFAULT_ZOOM = 5;

const map = L.map('map', {
    zoomControl: false,
    attributionControl: true,
    maxZoom: MAX_MAP_ZOOM
}).setView(DEFAULT_CENTER, DEFAULT_ZOOM);

window.map = map;

// Hintergrundkarte zuerst hinzufügen, damit Zoom-Grenzen für alle Layer feststehen
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: MAX_MAP_ZOOM
}).addTo(map);

function safeAddControl(factoryFn, label) {
    try {
        const ctrl = factoryFn();
        if (ctrl && typeof ctrl.addTo === 'function') {
            ctrl.addTo(map);
        }
    } catch (err) {
        console.warn(`Control "${label}" übersprungen:`, err);
    }
}

// Eigenes Home-Control (ersetzt leaflet.zoomhome ohne require-Abhängigkeit)
safeAddControl(() => {
    const HomeControl = L.Control.extend({
        options: { position: 'topleft' },
        onAdd() {
            const btn = L.DomUtil.create('button', 'leaflet-bar leaflet-control-home');
            btn.type = 'button';
            btn.title = 'Standardansicht (Deutschland)';
            btn.setAttribute('aria-label', 'Standardansicht (Deutschland)');
            btn.innerHTML = '<i class="fa fa-home" aria-hidden="true"></i>';
            btn.style.width = '30px';
            btn.style.height = '30px';
            btn.style.background = '#ffffff';
            btn.style.border = 'none';
            btn.style.cursor = 'pointer';
            btn.style.color = '#111827';

            L.DomEvent.disableClickPropagation(btn);
            L.DomEvent.on(btn, 'click', (e) => {
                L.DomEvent.preventDefault(e);
                map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
            });
            return btn;
        }
    });
    return new HomeControl();
}, 'HomeControl');

// Geocoder
if (L.Control && typeof L.Control.geocoder === 'function') {
    safeAddControl(() => L.Control.geocoder({
        defaultMarkGeocode: true,
        collapsed: false,
        position: 'topright'
    }), 'geocoder');
}

// Koordinatenanzeige
if (L.control && typeof L.control.mousePosition === 'function') {
    safeAddControl(() => L.control.mousePosition({
        position: 'bottomleft',
        numDigits: 5,
        prefix: 'Koordinaten:'
    }), 'mousePosition');
}

// Vollbild-Steuerung
if (L.control && typeof L.control.fullscreen === 'function') {
    safeAddControl(() => L.control.fullscreen({
        position: 'topleft',
        title: {
            'false': 'Vollbild anzeigen',
            'true': 'Vollbild schließen'
        }
    }), 'fullscreen');
}

// Maßstab
if (L.control && typeof L.control.graphicScale === 'function') {
    safeAddControl(() => L.control.graphicScale({
        fill: 'hollow',
        position: 'bottomleft'
    }), 'graphicScale');
}

// URL-Hash-Synchronisation (#zoom/lat/lng)
if (typeof L.Hash === 'function') {
    try {
        new L.Hash(map);
    } catch (err) {
        console.warn('L.Hash übersprungen:', err);
    }
}

// Attribution
if (map.attributionControl && typeof map.attributionControl.setPrefix === 'function') {
    map.attributionControl.setPrefix(
        '<a href="https://leafletjs.com" title="A JS library for interactive maps">Leaflet</a>'
    );
}