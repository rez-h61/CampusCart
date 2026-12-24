import { COLLEGE_COORDS, STORE_FALLBACK_COORDS } from './config.js';
import { escapeHtml } from './core.js';

const routeCache = new Map();
const mapInstances = new WeakMap();
let leafletLoadPromise = null;

function resolveStoreCoords(store) {
  const lat = Number(store?.lat);
  const lng = Number(store?.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0) {
    return { lat, lng };
  }
  return STORE_FALLBACK_COORDS[store?.name] || null;
}

function resolveCollegeCoords(collegeInput) {
  if (collegeInput && typeof collegeInput === 'object') {
    const lat = Number(collegeInput.lat);
    const lng = Number(collegeInput.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0) {
      return { lat, lng };
    }
    return COLLEGE_COORDS[collegeInput.name] || null;
  }
  return COLLEGE_COORDS[String(collegeInput || '')] || null;
}

export async function getRoadRoute(store, collegeInput) {
  const fallbackKm = Number(store?.sample_distance_km ?? 0);
  const storeCoords = resolveStoreCoords(store);
  const collegeCoords = resolveCollegeCoords(collegeInput);

  if (!storeCoords || !collegeCoords) {
    return { distanceKm: fallbackKm, geometry: null, source: 'sample', storeCoords, collegeCoords };
  }

  const cacheKey = `${storeCoords.lat},${storeCoords.lng}->${collegeCoords.lat},${collegeCoords.lng}`;
  if (routeCache.has(cacheKey)) {
    return routeCache.get(cacheKey);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${storeCoords.lng},${storeCoords.lat};${collegeCoords.lng},${collegeCoords.lat}?overview=simplified&geometries=geojson`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error('OSRM routing unavailable');
    const data = await res.json();
    const first = data?.routes?.[0];
    if (data?.code !== 'Ok' || !first || !Number.isFinite(first.distance)) {
      throw new Error('No road route returned');
    }

    const result = {
      distanceKm: Math.max(0.1, Math.round((first.distance / 1000) * 10) / 10),
      geometry: Array.isArray(first.geometry?.coordinates) ? first.geometry.coordinates : null,
      source: 'osrm',
      storeCoords,
      collegeCoords
    };
    routeCache.set(cacheKey, result);
    return result;
  } catch {
    return { distanceKm: fallbackKm, geometry: null, source: 'sample', storeCoords, collegeCoords };
  } finally {
    clearTimeout(timer);
  }
}

function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (leafletLoadPromise) return leafletLoadPromise;

  leafletLoadPromise = new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    document.head.appendChild(link);

    const script = document.createElement('script');
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.async = true;
    script.onload = () => resolve(window.L);
    script.onerror = () => reject(new Error('Leaflet failed to load'));
    document.head.appendChild(script);
  });

  return leafletLoadPromise;
}

export async function renderRouteMap(containerEl, storeName, collegeName, route) {
  if (!containerEl) return;

  if (!route?.storeCoords || !route?.collegeCoords) {
    containerEl.innerHTML = `<div class="route-map-fallback">${escapeHtml(storeName)} to ${escapeHtml(collegeName)} (${Number(route?.distanceKm || 0).toFixed(1)} km sample)</div>`;
    return;
  }

  try {
    const L = await loadLeaflet();
    let entry = mapInstances.get(containerEl);

    if (!entry) {
      containerEl.innerHTML = '';
      const map = L.map(containerEl, {
        zoomControl: true,
        attributionControl: true,
        scrollWheelZoom: false
      });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OSM',
        maxZoom: 18
      }).addTo(map);
      const layer = L.layerGroup().addTo(map);
      entry = { map, layer, lastBounds: null };

      const ResetControl = L.Control.extend({
        options: { position: 'topright' },
        onAdd() {
          const btn = L.DomUtil.create('button', 'route-reset-btn');
          btn.type = 'button';
          btn.textContent = 'Reset';
          btn.setAttribute('aria-label', 'Reset route view');
          L.DomEvent.disableClickPropagation(btn);
          L.DomEvent.on(btn, 'click', (e) => {
            L.DomEvent.preventDefault(e);
            if (entry.lastBounds) {
              entry.map.fitBounds(entry.lastBounds, { padding: [20, 20] });
            }
          });
          return btn;
        }
      });
      new ResetControl().addTo(map);

      mapInstances.set(containerEl, entry);
    }

    entry.layer.clearLayers();
    const sLatLng = [route.storeCoords.lat, route.storeCoords.lng];
    const cLatLng = [route.collegeCoords.lat, route.collegeCoords.lng];

    const boundsPoints = [sLatLng, cLatLng];
    if (Array.isArray(route.geometry) && route.geometry.length > 1) {
      const lineCoords = route.geometry.map(([lng, lat]) => [lat, lng]);
      L.polyline(lineCoords, { color: '#BE123C', weight: 4, opacity: 0.9 }).addTo(entry.layer);
      boundsPoints.push(...lineCoords);
    }

    L.circleMarker(sLatLng, { radius: 6, color: '#18181B', fillColor: '#FFFFFF', fillOpacity: 1, weight: 2.5 })
      .bindTooltip(storeName)
      .addTo(entry.layer);
    L.circleMarker(cLatLng, { radius: 6, color: '#BE123C', fillColor: '#BE123C', fillOpacity: 1, weight: 2 })
      .bindTooltip(collegeName)
      .addTo(entry.layer);

    entry.lastBounds = boundsPoints;
    entry.map.fitBounds(boundsPoints, { padding: [20, 20] });
    setTimeout(() => entry.map.invalidateSize(), 120);
  } catch {
    containerEl.innerHTML = `<div class="route-map-fallback">${escapeHtml(storeName)} to ${escapeHtml(collegeName)} (${Number(route.distanceKm).toFixed(1)} km ${route.source === 'osrm' ? 'road route' : 'sample'})</div>`;
  }
}
