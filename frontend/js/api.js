/**
 * FaciliMap Frontend API Client (T18 / T26 / T27)
 * Connects to T14/T15/T21 public APIs and T25/T22/T23/T24 Admin Auth & CRUD APIs.
 */

export const MAX_SEARCH_QUERY_LENGTH = 200;
export const ADMIN_FACILITY_STATUSES = Object.freeze(['operational', 'maintenance', 'inactive']);
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;

function normalizeBaseUrl(baseUrl) {
  return String(baseUrl ?? '').replace(/\/+$/, '');
}

function validateFacilityId(facilityId) {
  const idText = String(facilityId ?? '').trim();
  const idNum = Number(idText);
  if (!/^[1-9]\d*$/.test(idText) || !Number.isSafeInteger(idNum)) {
    throw new Error('facilityId must be a positive safe integer without leading zeros.');
  }
  return idText;
}

function requireAuthToken(token) {
  const clean = typeof token === 'string' ? token.trim() : '';
  if (!clean) {
    const error = new Error('Admin authentication token is required.');
    error.status = 401;
    throw error;
  }
  return clean;
}

async function parseJsonSafe(response) {
  if (!response || response.status === 204) {
    return null;
  }
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function createApiError(response, payload, fallbackMessage) {
  const retryAfterRaw = response?.headers?.get?.('Retry-After');
  const retryAfterNum = retryAfterRaw ? Number(retryAfterRaw) : NaN;
  let message =
    payload && typeof payload.error === 'string' && payload.error.trim()
      ? payload.error
      : `${fallbackMessage} (${response?.status ?? 'error'})`;

  if (response?.status === 429 && retryAfterRaw && !message.toLowerCase().includes('retry')) {
    message = `${message} Retry after ${retryAfterRaw}s.`;
  }

  const error = new Error(message);
  error.status = response?.status;
  if (Number.isFinite(retryAfterNum) && retryAfterNum > 0) {
    error.retryAfter = retryAfterNum;
  } else if (retryAfterRaw) {
    error.retryAfter = retryAfterRaw;
  }
  return error;
}

async function requestJson(url, { method = 'GET', token = '', body, signal, fallbackMessage } = {}) {
  const headers = { Accept: 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${requireAuthToken(token)}`;
  }

  const init = { method, headers, signal };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }

  const response = await fetch(url, init);
  const payload = await parseJsonSafe(response);

  if (!response.ok) {
    throw createApiError(response, payload, fallbackMessage || 'Request failed');
  }

  return payload;
}

export function sanitizeSearchQuery(query) {
  return String(query ?? '')
    .replaceAll('\0', '')
    .trim()
    .slice(0, MAX_SEARCH_QUERY_LENGTH);
}

export function buildFacilitiesUrl(baseUrl, { q = '', category = 'all', status = 'all' } = {}) {
  const normalizedBase = normalizeBaseUrl(baseUrl);
  const params = new URLSearchParams();

  const cleanQ = sanitizeSearchQuery(q);
  if (cleanQ) {
    params.set('q', cleanQ);
  }

  const cleanCategory = String(category ?? '').trim();
  if (cleanCategory && cleanCategory !== 'all') {
    params.set('category', cleanCategory);
  }

  const cleanStatus = String(status ?? '').trim().toLowerCase();
  if (cleanStatus && cleanStatus !== 'all') {
    params.set('status', cleanStatus);
  }

  const qs = params.toString();
  return qs ? `${normalizedBase}/facilities?${qs}` : `${normalizedBase}/facilities`;
}

export async function fetchFacilities({
  baseUrl,
  q = '',
  category = 'all',
  status = 'all',
  signal,
} = {}) {
  const url = buildFacilitiesUrl(baseUrl, { q, category, status });
  const payload = await requestJson(url, {
    signal,
    fallbackMessage: 'Failed to fetch facilities',
  });

  if (!Array.isArray(payload)) {
    throw new Error('Unexpected response format from /api/facilities');
  }

  return payload;
}

export function buildCategoriesUrl(baseUrl) {
  return `${normalizeBaseUrl(baseUrl)}/categories`;
}

export async function fetchCategories({ baseUrl, signal } = {}) {
  const url = buildCategoriesUrl(baseUrl);
  const payload = await requestJson(url, {
    signal,
    fallbackMessage: 'Failed to fetch categories',
  });

  if (!Array.isArray(payload)) {
    throw new Error('Unexpected response format from /api/categories');
  }

  return payload;
}

export function buildFacilityDetailUrl(baseUrl, facilityId) {
  const idText = validateFacilityId(facilityId);
  return `${normalizeBaseUrl(baseUrl)}/facilities/${idText}`;
}

export async function fetchFacilityById({ baseUrl, facilityId, signal } = {}) {
  const url = buildFacilityDetailUrl(baseUrl, facilityId);
  const payload = await requestJson(url, {
    signal,
    fallbackMessage: 'Failed to fetch facility',
  });

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Unexpected response format from /api/facilities/:id');
  }

  return payload;
}

// ============================================================================
// Admin Authentication (T25) & Facility CRUD (T22 / T23 / T24)
// ============================================================================

export function buildAdminLoginUrl(baseUrl) {
  return `${normalizeBaseUrl(baseUrl)}/admin/login`;
}

export function buildAdminMeUrl(baseUrl) {
  return `${normalizeBaseUrl(baseUrl)}/admin/me`;
}

export function buildAdminLogoutUrl(baseUrl) {
  return `${normalizeBaseUrl(baseUrl)}/admin/logout`;
}

export function buildAdminFacilitiesUrl(baseUrl) {
  return `${normalizeBaseUrl(baseUrl)}/admin/facilities`;
}

export function buildAdminFacilityItemUrl(baseUrl, facilityId) {
  const idText = validateFacilityId(facilityId);
  return `${normalizeBaseUrl(baseUrl)}/admin/facilities/${idText}`;
}

function validateOptionalTextField(value, fieldLabel) {
  if (value === undefined || value === null) {
    return null;
  }
  const trimmed = String(value).trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.length > 200 || CONTROL_CHAR_REGEX.test(trimmed)) {
    throw new Error(`${fieldLabel} must be 200 characters or fewer without control characters.`);
  }
  return trimmed;
}

/**
 * Validate and build the exact 8-key payload accepted by POST/PUT /api/admin/facilities.
 * @param {object} input
 * @returns {object}
 */
export function buildAdminFacilityPayload(input = {}) {
  if (!input || typeof input !== 'object') {
    throw new Error('Facility payload must be an object.');
  }

  const categoryIdNum = Number(input.category_id);
  if (!Number.isSafeInteger(categoryIdNum) || categoryIdNum <= 0) {
    throw new Error('category_id must be a positive integer.');
  }

  const name = typeof input.name === 'string' ? input.name.trim() : String(input.name ?? '').trim();
  if (!name || name.length > 200 || CONTROL_CHAR_REGEX.test(name)) {
    throw new Error('Facility name is required (1–200 characters, no control characters).');
  }

  const lat = Number(input.latitude);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw new Error('Latitude must be a valid number between -90 and 90.');
  }

  const lng = Number(input.longitude);
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw new Error('Longitude must be a valid number between -180 and 180.');
  }

  const status = String(input.status ?? '').trim().toLowerCase();
  if (!ADMIN_FACILITY_STATUSES.includes(status)) {
    throw new Error('Status must be operational, maintenance, or inactive.');
  }

  return {
    category_id: categoryIdNum,
    name,
    building: validateOptionalTextField(input.building, 'Building'),
    floor: validateOptionalTextField(input.floor, 'Floor'),
    latitude: lat,
    longitude: lng,
    opening_hours: validateOptionalTextField(input.opening_hours, 'Opening hours'),
    status,
  };
}

export async function loginAdmin({ baseUrl, email, password, signal } = {}) {
  const cleanEmail = String(email ?? '').trim();
  if (!cleanEmail || cleanEmail.length > 254 || CONTROL_CHAR_REGEX.test(cleanEmail)) {
    throw new Error('Please enter a valid admin email address (1–254 characters).');
  }
  if (typeof password !== 'string' || password.length === 0) {
    throw new Error('Please enter your admin password.');
  }

  const payload = await requestJson(buildAdminLoginUrl(baseUrl), {
    method: 'POST',
    body: { email: cleanEmail, password },
    signal,
    fallbackMessage: 'Admin sign-in failed',
  });

  if (
    !payload ||
    typeof payload.access_token !== 'string' ||
    !payload.access_token ||
    payload.user?.role !== 'admin'
  ) {
    throw new Error('Unexpected response format from /api/admin/login');
  }

  return payload;
}

export async function fetchAdminMe({ baseUrl, token, signal } = {}) {
  const payload = await requestJson(buildAdminMeUrl(baseUrl), {
    method: 'GET',
    token,
    signal,
    fallbackMessage: 'Failed to verify admin session',
  });

  if (!payload || payload.user?.role !== 'admin') {
    throw new Error('Unexpected response format from /api/admin/me');
  }

  return payload;
}

export async function logoutAdmin({ baseUrl, token, signal } = {}) {
  await requestJson(buildAdminLogoutUrl(baseUrl), {
    method: 'POST',
    token,
    signal,
    fallbackMessage: 'Failed to log out admin session',
  });
}

export async function createAdminFacility({ baseUrl, token, facility, signal } = {}) {
  const body = buildAdminFacilityPayload(facility);
  const payload = await requestJson(buildAdminFacilitiesUrl(baseUrl), {
    method: 'POST',
    token,
    body,
    signal,
    fallbackMessage: 'Failed to create facility',
  });

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Unexpected response format from POST /api/admin/facilities');
  }

  return payload;
}

export async function updateAdminFacility({ baseUrl, token, facilityId, facility, signal } = {}) {
  const body = buildAdminFacilityPayload(facility);
  const payload = await requestJson(buildAdminFacilityItemUrl(baseUrl, facilityId), {
    method: 'PUT',
    token,
    body,
    signal,
    fallbackMessage: 'Failed to update facility',
  });

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Unexpected response format from PUT /api/admin/facilities/:id');
  }

  return payload;
}

export async function softDeleteAdminFacility({ baseUrl, token, facilityId, signal } = {}) {
  const payload = await requestJson(buildAdminFacilityItemUrl(baseUrl, facilityId), {
    method: 'DELETE',
    token,
    signal,
    fallbackMessage: 'Failed to deactivate facility',
  });

  return payload ?? { facility_id: Number(validateFacilityId(facilityId)), status: 'inactive' };
}
