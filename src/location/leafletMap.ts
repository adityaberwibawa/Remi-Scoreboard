import { Colors } from '../theme';
import { isValidCoordinate, type GeoPoint } from './geo';

export interface LeafletMapState {
  current: GeoPoint | null;
  center: GeoPoint | null;
  radius: number;
}

export type LeafletMapMessage =
  | { type: 'ready' }
  | { type: 'error' }
  | { type: 'tile-error' }
  | { type: 'tiles-ok' }
  | { type: 'select'; latitude: number; longitude: number };

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const LEAFLET_CSS_URL = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
const LEAFLET_JS_URL = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
const LEAFLET_CSS_INTEGRITY = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
const LEAFLET_JS_INTEGRITY = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';

function normalizePoint(point: GeoPoint | null): GeoPoint | null {
  if (!point || !isValidCoordinate(point)) return null;
  return { latitude: point.latitude, longitude: point.longitude };
}

function normalizeState(state: LeafletMapState): LeafletMapState {
  const radius = Number.isFinite(state.radius) ? state.radius : 250;
  return {
    current: normalizePoint(state.current),
    center: normalizePoint(state.center),
    radius: Math.max(1, radius),
  };
}

function serializeState(state: LeafletMapState): string {
  return JSON.stringify(normalizeState(state)).replace(/</g, '\\u003c');
}

export function buildMapUpdateScript(state: LeafletMapState): string {
  return `window.__updateMapState && window.__updateMapState(${serializeState(state)}); true;`;
}

export function buildMapHtml(initial: LeafletMapState): string {
  const stateJson = serializeState(initial);

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<title>Peta lokasi</title>
<link rel="stylesheet" href="${LEAFLET_CSS_URL}" integrity="${LEAFLET_CSS_INTEGRITY}" crossorigin="" />
<style>
html, body, #map { width: 100%; height: 100%; margin: 0; padding: 0; background: ${Colors.raised}; }
body { overflow: hidden; }
.leaflet-container { font-family: sans-serif; background: ${Colors.raised}; }
.leaflet-container .leaflet-control-attribution { font-size: 10px; line-height: 1.4; padding: 2px 6px; background: rgba(16, 20, 21, 0.86); color: ${Colors.ink}; }
.leaflet-container .leaflet-control-attribution a { color: ${Colors.accent}; }
.remi-pin { background: transparent; border: 0; }
</style>
</head>
<body>
<div id="map" role="application" aria-label="Peta lokasi saat ini dan area bermain"></div>
<script>
window.setTimeout(function () {
  if (!window.__remiMapSettled && window.ReactNativeWebView) {
    window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'error' }));
  }
}, 15000);
</script>
<script src="${LEAFLET_JS_URL}" integrity="${LEAFLET_JS_INTEGRITY}" crossorigin=""></script>
<script>
(function () {
  window.__remiMapSettled = true;

  function emit(type, payload) {
    var message = payload || {};
    message.type = type;
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify(message));
    }
  }

  window.addEventListener('error', function () { emit('error'); });

  if (!window.L) {
    emit('error');
    return;
  }

  var map = L.map('map', {
    zoomControl: false,
    attributionControl: true,
    minZoom: 3,
    maxZoom: 19,
    tap: true,
  });

  L.tileLayer('${TILE_URL}', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);
  map.attributionControl.setPrefix(false);

  function pinIcon(color) {
    return L.divIcon({
      className: 'remi-pin',
      html: '<span style="display:block;width:18px;height:18px;border-radius:50%;background:' + color + ';border:3px solid ${Colors.coal};box-sizing:border-box;box-shadow:0 0 0 2px ${Colors.ink};"></span>',
      iconSize: [18, 18],
      iconAnchor: [9, 9],
    });
  }

  var currentMarker = null;
  var centerMarker = null;
  var areaCircle = null;
  var state = null;

  function applyState(next, initial) {
    state = {
      current: next && next.current ? next.current : null,
      center: next && next.center ? next.center : null,
      radius: Math.max(1, Number(next && next.radius) || 250),
    };

    if (state.current) {
      var currentLatLng = [state.current.latitude, state.current.longitude];
      if (!currentMarker) {
        currentMarker = L.marker(currentLatLng, {
          icon: pinIcon('${Colors.accent}'),
          interactive: false,
          keyboard: false,
        }).addTo(map);
      } else {
        currentMarker.setLatLng(currentLatLng);
      }
    } else if (currentMarker) {
      map.removeLayer(currentMarker);
      currentMarker = null;
    }

    if (state.center) {
      var centerLatLng = [state.center.latitude, state.center.longitude];
      if (!centerMarker) {
        centerMarker = L.marker(centerLatLng, {
          icon: pinIcon('${Colors.gold}'),
          interactive: false,
          keyboard: false,
        }).addTo(map);
      } else {
        centerMarker.setLatLng(centerLatLng);
      }
      if (!areaCircle) {
        areaCircle = L.circle(centerLatLng, {
          radius: state.radius,
          color: '${Colors.accent}',
          weight: 2,
          fillColor: '${Colors.accent}',
          fillOpacity: 0.16,
          interactive: false,
        }).addTo(map);
      } else {
        areaCircle.setLatLng(centerLatLng);
        areaCircle.setRadius(state.radius);
      }
    } else {
      if (centerMarker) {
        map.removeLayer(centerMarker);
        centerMarker = null;
      }
      if (areaCircle) {
        map.removeLayer(areaCircle);
        areaCircle = null;
      }
    }

    if (initial) {
      if (state.center) {
        var bounds = L.latLng(state.center.latitude, state.center.longitude).toBounds(
          Math.max(state.radius * 1.8, 200)
        );
        if (state.current) {
          bounds.extend([state.current.latitude, state.current.longitude]);
        }
        map.fitBounds(bounds, { padding: [24, 24], maxZoom: 17 });
      } else if (state.current) {
        map.setView([state.current.latitude, state.current.longitude], 15);
      } else {
        map.setView([-6.2088, 106.8456], 12);
      }
    }
  }

  var tilesLoaded = false;
  var tileErrorTimer = null;
  map.on('tileload', function () {
    if (tilesLoaded) return;
    tilesLoaded = true;
    if (tileErrorTimer) clearTimeout(tileErrorTimer);
    emit('tiles-ok');
  });
  map.on('tileerror', function () {
    if (tilesLoaded || tileErrorTimer) return;
    tileErrorTimer = setTimeout(function () {
      if (!tilesLoaded) emit('tile-error');
    }, 2500);
  });

  map.on('click', function (event) {
    emit('select', { latitude: event.latlng.lat, longitude: event.latlng.lng });
  });

  window.__updateMapState = function (next) {
    applyState(next, false);
  };

  applyState(${stateJson}, true);
  emit('ready');
})();
</script>
</body>
</html>`;
}

export function parseMapMessage(raw: string): LeafletMapMessage | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;

  const data = parsed as Record<string, unknown>;
  if (data.type === 'select') {
    const { latitude, longitude } = data;
    if (typeof latitude !== 'number' || typeof longitude !== 'number') return null;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
    return { type: 'select', latitude, longitude };
  }
  if (
    data.type === 'ready' ||
    data.type === 'error' ||
    data.type === 'tile-error' ||
    data.type === 'tiles-ok'
  ) {
    return { type: data.type };
  }
  return null;
}
