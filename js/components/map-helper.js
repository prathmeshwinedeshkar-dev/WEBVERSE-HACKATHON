/**
 * MEDORA — Reusable Leaflet & OpenStreetMap Helper
 * Supports distinct layers, legend, user-triggered geolocation with accuracy circle,
 * bidirectional card<->marker highlighting, external Google Maps / OSM directions,
 * and tile-load fallback.
 */

import { DEFAULT_CITY_CENTER } from '../utils/seed-data.js';
import { buildDirectionsUrl, haversineKm, showToast } from '../utils/dom.js';

export function createMedoraMap(containerId, { center = DEFAULT_CITY_CENTER, zoom = 12 } = {}) {
  if (typeof L === 'undefined') {
    const node = document.getElementById(containerId);
    if (node) {
      node.innerHTML = '';
      const msg = document.createElement('div');
      msg.className = 'empty-state';
      msg.textContent = 'Interactive map is unavailable offline. Use the list cards and Get Directions links below.';
      node.appendChild(msg);
    }
    return null;
  }

  const map = L.map(containerId, {
    center: [center.lat, center.lng],
    zoom,
    scrollWheelZoom: false
  });

  const tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
    maxZoom: 19
  }).addTo(map);

  tileLayer.on('tileerror', () => {
    showToast('Map tiles are slow to load right now, but directions links still work.', 'warning');
  });

  const layerGroups = {};
  const markerById = new Map();
  let userMarker = null;
  let userAccuracyCircle = null;
  let userCoords = null;

  function getGroup(layerName) {
    if (!layerGroups[layerName]) {
      layerGroups[layerName] = L.layerGroup().addTo(map);
    }
    return layerGroups[layerName];
  }

  function makeBadgeIcon(color, faIcon) {
    return L.divIcon({
      className: 'medora-map-pin',
      html: `<div style="width:32px;height:32px;border-radius:50%;background:${color};color:#fff;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 3px 8px rgba(0,0,0,0.25);font-size:13px;"><i class="fa-solid ${faIcon}"></i></div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
      popupAnchor: [0, -14]
    });
  }

  function buildPopupDom({ name, subtitle, hours, phone, coords }) {
    const wrap = document.createElement('div');
    wrap.style.minWidth = '195px';
    const titleEl = document.createElement('strong');
    titleEl.textContent = name;
    wrap.appendChild(titleEl);

    if (subtitle) {
      const sub = document.createElement('div');
      sub.style.fontSize = '12px';
      sub.style.color = '#475569';
      sub.style.marginTop = '3px';
      sub.textContent = subtitle;
      wrap.appendChild(sub);
    }
    if (hours) {
      const hr = document.createElement('div');
      hr.style.fontSize = '12px';
      hr.style.marginTop = '3px';
      hr.textContent = hours;
      wrap.appendChild(hr);
    }
    if (userCoords && coords) {
      const dist = haversineKm(userCoords, coords);
      if (dist !== null) {
        const dEl = document.createElement('div');
        dEl.style.fontSize = '12px';
        dEl.style.fontWeight = '600';
        dEl.style.color = '#1E4F7D';
        dEl.style.marginTop = '3px';
        dEl.textContent = `${dist} km away`;
        wrap.appendChild(dEl);
      }
    }
    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '8px';
    actions.style.marginTop = '8px';
    if (phone) {
      const callA = document.createElement('a');
      callA.href = `tel:${phone}`;
      callA.textContent = 'Call';
      callA.style.fontSize = '12px';
      callA.style.fontWeight = '600';
      actions.appendChild(callA);
    }
    if (coords) {
      const dirA = document.createElement('a');
      dirA.href = buildDirectionsUrl(coords, userCoords);
      dirA.target = '_blank';
      dirA.rel = 'noopener noreferrer';
      dirA.textContent = 'Get Directions';
      dirA.style.fontSize = '12px';
      dirA.style.fontWeight = '600';
      actions.appendChild(dirA);
    }
    wrap.appendChild(actions);
    return wrap;
  }

  function setLayerMarkers(layerName, items, { color, icon, onMarkerSelect } = {}) {
    const group = getGroup(layerName);
    group.clearLayers();
    items.forEach((item) => {
      const coords = item.location || item.approxLocation;
      if (!coords || typeof coords.lat !== 'number') return;
      const marker = L.marker([coords.lat, coords.lng], { icon: makeBadgeIcon(color, icon) });
      marker.bindPopup(() => buildPopupDom({
        name: item.name || item.title,
        subtitle: item.address || item.area || item.serviceArea,
        hours: item.is24x7 ? 'Open 24 hours' : (item.openingTime ? `${item.openingTime} – ${item.closingTime}` : item.availability),
        phone: item.phone || item.emergencyPhone,
        coords
      }));
      marker.on('click', () => {
        if (onMarkerSelect) onMarkerSelect(item.id);
      });
      marker.addTo(group);
      if (item.id) markerById.set(item.id, marker);
    });
  }

  function addCoarseAreaCircles(layerName, areas, { color = '#DC2626', fillColor = '#FCA5A5' } = {}) {
    const group = getGroup(layerName);
    group.clearLayers();
    areas.forEach((areaObj) => {
      const circle = L.circle([areaObj.lat, areaObj.lng], {
        radius: areaObj.radiusMeters || 1200,
        color,
        fillColor,
        fillOpacity: 0.22,
        weight: 1.5
      }).addTo(group);
      circle.bindPopup(() => {
        const div = document.createElement('div');
        const b = document.createElement('strong');
        b.textContent = areaObj.label;
        const p = document.createElement('div');
        p.style.fontSize = '12px';
        p.textContent = areaObj.note || 'Approximate privacy-protected area only.';
        div.append(b, p);
        return div;
      });
    });
  }

  function toggleLayer(layerName, visible) {
    const group = layerGroups[layerName];
    if (!group) return;
    if (visible && !map.hasLayer(group)) group.addTo(map);
    if (!visible && map.hasLayer(group)) map.removeLayer(group);
  }

  function focusItem(id) {
    const marker = markerById.get(id);
    if (marker) {
      map.setView(marker.getLatLng(), Math.max(map.getZoom(), 14), { animate: true });
      marker.openPopup();
    }
  }

  function setUserLocation(coords, accuracy = 350) {
    userCoords = coords;
    if (userMarker) map.removeLayer(userMarker);
    if (userAccuracyCircle) map.removeLayer(userAccuracyCircle);

    userAccuracyCircle = L.circle([coords.lat, coords.lng], {
      radius: Math.min(accuracy, 1500),
      color: '#3B82C4',
      fillColor: '#3B82C4',
      fillOpacity: 0.14,
      weight: 1.5
    }).addTo(map);

    userMarker = L.circleMarker([coords.lat, coords.lng], {
      radius: 8,
      color: '#FFFFFF',
      weight: 3,
      fillColor: '#1E4F7D',
      fillOpacity: 1
    }).addTo(map).bindPopup('You are here').openPopup();

    map.setView([coords.lat, coords.lng], 13, { animate: true });
  }

  function requestUserLocation() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation is not supported in this browser.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          setUserLocation(coords, pos.coords.accuracy);
          resolve(coords);
        },
        () => reject(new Error('No problem. You can type your area instead.')),
        { enableHighAccuracy: true, timeout: 9000 }
      );
    });
  }

  return {
    map,
    setLayerMarkers,
    addCoarseAreaCircles,
    toggleLayer,
    focusItem,
    setUserLocation,
    requestUserLocation,
    invalidateSize: () => setTimeout(() => map.invalidateSize(), 120)
  };
}
