/**
 * FaciliMap Draggable Issue Pin Module (T37)
 * Provides 2D Leaflet draggable marker placement for Screen 3 Report Form
 * and automatic 3D-to-2D fallback pin placement on the main campus map.
 */

export const REPORT_PIN_STORAGE_KEY = 'facilimap_reported_pin_v1';

/**
 * Normalize raw coordinates into 5-decimal reported_lat/reported_lng within valid bounds.
 * @param {number | string} lat
 * @param {number | string} lng
 * @param {[number, number]} fallback
 * @returns {{ reported_lat: number, reported_lng: number, latitude: number, longitude: number }}
 */
export function normalizeReportedCoords(lat, lng, fallback = [3.1282, 101.6506]) {
  const numLat = Number(lat);
  const numLng = Number(lng);
  const validLat = Number.isFinite(numLat) && numLat >= -90 && numLat <= 90;
  const validLng = Number.isFinite(numLng) && numLng >= -180 && numLng <= 180;

  const finalLat = Number((validLat ? numLat : Number(fallback[0]) || 3.1282).toFixed(5));
  const finalLng = Number((validLng ? numLng : Number(fallback[1]) || 101.6506).toFixed(5));

  return {
    reported_lat: finalLat,
    reported_lng: finalLng,
    latitude: finalLat,
    longitude: finalLng,
  };
}

export function saveReportedPinDraft(
  storage = globalThis.localStorage,
  { reported_lat, reported_lng, source = '' } = {}
) {
  if (!storage || typeof storage.setItem !== 'function') return null;
  const normalized = normalizeReportedCoords(reported_lat, reported_lng);
  const record = {
    reported_lat: normalized.reported_lat,
    reported_lng: normalized.reported_lng,
    source: String(source ?? '').trim(),
    updated_at: new Date().toISOString(),
  };

  try {
    storage.setItem(REPORT_PIN_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota / private-mode errors.
  }

  return record;
}

export function loadReportedPinDraft(storage = globalThis.localStorage) {
  if (!storage || typeof storage.getItem !== 'function') return null;
  try {
    const raw = storage.getItem(REPORT_PIN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const lat = Number(parsed?.reported_lat);
    const lng = Number(parsed?.reported_lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return {
      ...normalizeReportedCoords(lat, lng),
      source: String(parsed?.source ?? ''),
      updated_at: parsed?.updated_at ?? null,
    };
  } catch {
    return null;
  }
}

export function clearReportedPinDraft(storage = globalThis.localStorage) {
  try {
    storage?.removeItem?.(REPORT_PIN_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export function createDraggablePinIcon(leafletLib) {
  if (!leafletLib || typeof leafletLib.divIcon !== 'function') {
    return undefined;
  }

  return leafletLib.divIcon({
    className: 'report-pin-marker',
    iconSize: [34, 42],
    iconAnchor: [17, 40],
    popupAnchor: [0, -36],
    html: `<span class="report-pin-glyph" title="Drag issue pin">
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.1" aria-hidden="true">
        <path d="M12 21s-6-5.686-6-10a6 6 0 1 1 12 0c0 4.314-6 10-6 10Z" fill="#dc2626" stroke="#ffffff" />
        <circle cx="12" cy="11" r="2.3" fill="#ffffff" stroke="none" />
      </svg>
    </span>`,
  });
}

function createBoundIssueMarker(map, leafletLib, coords, onMove) {
  const icon = createDraggablePinIcon(leafletLib);
  const marker = leafletLib.marker([coords.reported_lat, coords.reported_lng], {
    draggable: true,
    ...(icon ? { icon } : {}),
  });

  if (typeof marker.bindTooltip === 'function') {
    marker.bindTooltip('Drag pin or tap map to set issue location', {
      direction: 'top',
      offset: [0, -34],
    });
  }

  marker.addTo(map);

  marker.on?.('dragend', () => {
    const pos = marker.getLatLng?.();
    if (!pos) return;
    const next = normalizeReportedCoords(pos.lat, pos.lng);
    marker.setLatLng?.([next.reported_lat, next.reported_lng]);
    onMove?.(next, 'marker-drag');
  });

  const handleMapClick = (event) => {
    const latlng = event?.latlng;
    if (!latlng) return;
    const next = normalizeReportedCoords(latlng.lat, latlng.lng);
    marker.setLatLng?.([next.reported_lat, next.reported_lng]);
    onMove?.(next, 'map-tap');
  };

  map.on?.('click', handleMapClick);

  return {
    marker,
    unbind() {
      map.off?.('click', handleMapClick);
      marker.remove?.();
    },
  };
}

/**
 * Embedded 2D Leaflet draggable pin map inside Screen 3 Report Form.
 * @param {object} options
 * @returns {object}
 */
export function createEmbeddedReportPinMap({
  containerEl = null,
  fallbackEl = null,
  config = {},
  leafletLib = globalThis.L,
  initialCoords = null,
  onPinMove = null,
} = {}) {
  const defaultCenter = Array.isArray(config.defaultCenter) ? config.defaultCenter : [3.1282, 101.6506];
  let current = initialCoords
    ? normalizeReportedCoords(initialCoords.lat ?? initialCoords.reported_lat, initialCoords.lng ?? initialCoords.reported_lng, defaultCenter)
    : normalizeReportedCoords(defaultCenter[0], defaultCenter[1], defaultCenter);

  let map = null;
  let boundMarker = null;

  function ensureInit() {
    if (map) return true;

    if (!containerEl || !leafletLib || typeof leafletLib.map !== 'function') {
      if (fallbackEl) fallbackEl.hidden = false;
      return false;
    }

    if (fallbackEl) fallbackEl.hidden = true;

    map = leafletLib.map(containerEl, {
      center: [current.reported_lat, current.reported_lng],
      zoom: 18,
      minZoom: config.minZoom ?? 15,
      maxZoom: config.maxZoom ?? 19,
      ...(config.campusBounds ? { maxBounds: config.campusBounds, maxBoundsViscosity: 0.7 } : {}),
      zoomControl: true,
    });

    if (typeof leafletLib.tileLayer === 'function' && config.osmTileUrl) {
      leafletLib
        .tileLayer(config.osmTileUrl, {
          minZoom: config.minZoom ?? 15,
          maxZoom: config.maxZoom ?? 19,
          attribution: config.osmAttribution ?? '',
        })
        .addTo(map);
    }

    boundMarker = createBoundIssueMarker(map, leafletLib, current, (next, source) => {
      current = next;
      onPinMove?.(next.reported_lat, next.reported_lng, source);
    });

    return true;
  }

  function setPosition(lat, lng, { pan = true } = {}) {
    current = normalizeReportedCoords(lat, lng, defaultCenter);
    if (boundMarker?.marker) {
      boundMarker.marker.setLatLng?.([current.reported_lat, current.reported_lng]);
    }
    if (pan && map) {
      map.panTo?.([current.reported_lat, current.reported_lng], { animate: true });
    }
    return current;
  }

  function invalidateSize() {
    map?.invalidateSize?.();
  }

  function destroy() {
    boundMarker?.unbind();
    boundMarker = null;
    map?.remove?.();
    map = null;
  }

  return {
    ensureInit,
    setPosition,
    invalidateSize,
    getCoordinates: () => ({ ...current }),
    destroy,
  };
}

/**
 * Full-stage 2D pin placement controller on the main Leaflet map (triggered automatically
 * when Report Issue is clicked from 3D view, or via "Pick on Full 2D Map").
 * @param {object} options
 * @returns {object}
 */
export function createMainMapPinPlacement({
  mapController = null,
  config = {},
  leafletLib = globalThis.L,
  barEl = null,
  titleEl = null,
  coordsEl = null,
  confirmBtn = null,
  cancelBtn = null,
  onPinMove = null,
  onConfirm = null,
  onCancel = null,
} = {}) {
  const defaultCenter = Array.isArray(config.defaultCenter) ? config.defaultCenter : [3.1282, 101.6506];
  let active = false;
  let from3D = false;
  let linkedFacility = null;
  let current = normalizeReportedCoords(defaultCenter[0], defaultCenter[1], defaultCenter);
  let boundMarker = null;

  function updateBarReadout() {
    if (coordsEl) {
      coordsEl.textContent = `${current.reported_lat.toFixed(5)}, ${current.reported_lng.toFixed(5)}`;
    }
  }

  function cleanupMarker() {
    boundMarker?.unbind();
    boundMarker = null;
  }

  function start(initialCoords = null, { from3D: startedFrom3D = false, facility = null } = {}) {
    const map = mapController?.map;
    cleanupMarker();

    from3D = Boolean(startedFrom3D);
    linkedFacility = facility ?? null;

    const fallback = mapController?.getViewport?.()
      ? [mapController.getViewport().lat, mapController.getViewport().lng]
      : defaultCenter;

    current = initialCoords
      ? normalizeReportedCoords(
          initialCoords.lat ?? initialCoords.reported_lat ?? initialCoords.latitude,
          initialCoords.lng ?? initialCoords.reported_lng ?? initialCoords.longitude,
          fallback
        )
      : normalizeReportedCoords(fallback[0], fallback[1], defaultCenter);

    if (map && leafletLib && typeof leafletLib.marker === 'function') {
      boundMarker = createBoundIssueMarker(map, leafletLib, current, (next, source) => {
        current = next;
        updateBarReadout();
        onPinMove?.(next.reported_lat, next.reported_lng, source);
      });
      map.setView?.([current.reported_lat, current.reported_lng], Math.max(map.getZoom?.() ?? 17, 18), {
        animate: true,
      });
    }

    active = true;
    if (titleEl) {
      titleEl.textContent = from3D
        ? 'Switched from 3D to 2D pin placement — drag pin or tap map'
        : '2D Issue Pin Placement — drag pin or tap map';
    }
    updateBarReadout();
    if (barEl) barEl.hidden = false;

    return { ...current };
  }

  function confirm() {
    if (!active) return null;
    const result = { ...current };
    const meta = { from3D, facility: linkedFacility };
    active = false;
    cleanupMarker();
    if (barEl) barEl.hidden = true;
    onConfirm?.(result, meta);
    return result;
  }

  function cancel({ silent = false } = {}) {
    if (!active) return false;
    active = false;
    cleanupMarker();
    if (barEl) barEl.hidden = true;
    if (!silent) {
      onCancel?.({ from3D, facility: linkedFacility });
    }
    return true;
  }

  confirmBtn?.addEventListener?.('click', () => confirm());
  cancelBtn?.addEventListener?.('click', () => cancel());

  return {
    start,
    confirm,
    cancel,
    isActive: () => active,
    getCoordinates: () => ({ ...current }),
  };
}
