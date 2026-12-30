import { env } from '../config/env.js';
import {
  buildGeodesicArc,
  buildRouteWaypoints,
  haversineDistanceKm,
  HUB_COORDINATES,
  isValidCoordinates,
  resolveHubCoords,
  sanitizeCoordinates,
} from '../shared/logisticsIntelligence.js';

export const ALLOWED_MAP_STYLES = new Set(['osm-bright', 'dark-matter']);

const COUNTRY_NAME_TO_CODE = {
  India: 'in',
  Singapore: 'sg',
  'United Arab Emirates': 'ae',
  'United Kingdom': 'gb',
  'United States': 'us',
  Germany: 'de',
  Australia: 'au',
  Japan: 'jp',
};

class TtlCache {
  constructor(maxEntries = 300, defaultTtlMs = 6 * 60 * 60 * 1000) {
    this.maxEntries = maxEntries;
    this.defaultTtlMs = defaultTtlMs;
    this.store = new Map();
  }

  get(key) {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    // Refresh recency for simple LRU eviction
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key, value, ttlMs = this.defaultTtlMs) {
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) this.store.delete(oldestKey);
    }
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }
}

const geocodeCache = new TtlCache(300, 7 * 24 * 60 * 60 * 1000);
const autocompleteCache = new TtlCache(250, 6 * 60 * 60 * 1000);
const routeCache = new TtlCache(250, 24 * 60 * 60 * 1000);
const tileCache = new TtlCache(450, 24 * 60 * 60 * 1000);

export function hasGeoapifyKey() {
  return Boolean(env.GEOAPIFY_API_KEY && env.GEOAPIFY_API_KEY.length >= 16);
}

function hubCodeForCity(city = '', country = 'India') {
  const resolved = resolveHubCoords(city, country);
  if (resolved?.hubCode) return resolved.hubCode;
  const clean = String(city || country || 'LOC')
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase()
    .slice(0, 3);
  return `${clean || 'LOC'}-PT`;
}

function buildFallbackSuggestions(text = '', country = '') {
  const q = String(text || '').trim().toLowerCase();
  if (q.length < 2) return [];
  const entries = [
    { city: 'Bengaluru', state: 'Karnataka', country: 'India', countryCode: 'IN', postalCode: '560038', ...HUB_COORDINATES.Bengaluru },
    { city: 'Hyderabad', state: 'Telangana', country: 'India', countryCode: 'IN', postalCode: '500081', ...HUB_COORDINATES.Hyderabad },
    { city: 'Mumbai', state: 'Maharashtra', country: 'India', countryCode: 'IN', postalCode: '400050', ...HUB_COORDINATES.Mumbai },
    { city: 'New Delhi', state: 'Delhi', country: 'India', countryCode: 'IN', postalCode: '110001', ...HUB_COORDINATES['New Delhi'] },
    { city: 'Chennai', state: 'Tamil Nadu', country: 'India', countryCode: 'IN', postalCode: '600001', ...HUB_COORDINATES.Chennai },
    { city: 'Kolkata', state: 'West Bengal', country: 'India', countryCode: 'IN', postalCode: '700001', ...HUB_COORDINATES.Kolkata },
    { city: 'Pune', state: 'Maharashtra', country: 'India', countryCode: 'IN', postalCode: '411001', ...HUB_COORDINATES.Pune },
    { city: 'Ahmedabad', state: 'Gujarat', country: 'India', countryCode: 'IN', postalCode: '380001', ...HUB_COORDINATES.Ahmedabad },
    { city: 'Jaipur', state: 'Rajasthan', country: 'India', countryCode: 'IN', postalCode: '302001', ...HUB_COORDINATES.Jaipur },
    { city: 'Kochi', state: 'Kerala', country: 'India', countryCode: 'IN', postalCode: '682001', ...HUB_COORDINATES.Kochi },
    { city: 'Chandigarh', state: 'Chandigarh', country: 'India', countryCode: 'IN', postalCode: '160001', ...HUB_COORDINATES.Chandigarh },
    { city: 'Indore', state: 'Madhya Pradesh', country: 'India', countryCode: 'IN', postalCode: '452001', ...HUB_COORDINATES.Indore },
    { city: 'Nagpur', state: 'Maharashtra', country: 'India', countryCode: 'IN', postalCode: '440001', ...HUB_COORDINATES.Nagpur },
    { city: 'Coimbatore', state: 'Tamil Nadu', country: 'India', countryCode: 'IN', postalCode: '641001', ...HUB_COORDINATES.Coimbatore },
    { city: 'Singapore', state: 'Central Region', country: 'Singapore', countryCode: 'SG', postalCode: '018956', ...HUB_COORDINATES.Singapore },
    { city: 'Dubai', state: 'Dubai', country: 'United Arab Emirates', countryCode: 'AE', postalCode: '00000', ...HUB_COORDINATES.Dubai },
    { city: 'London', state: 'England', country: 'United Kingdom', countryCode: 'GB', postalCode: 'EC1A 1BB', ...HUB_COORDINATES.London },
    { city: 'New York', state: 'New York', country: 'United States', countryCode: 'US', postalCode: '10001', ...HUB_COORDINATES['New York'] },
    { city: 'Frankfurt', state: 'Hesse', country: 'Germany', countryCode: 'DE', postalCode: '60311', ...HUB_COORDINATES.Frankfurt },
    { city: 'Sydney', state: 'New South Wales', country: 'Australia', countryCode: 'AU', postalCode: '2000', ...HUB_COORDINATES.Sydney },
    { city: 'Tokyo', state: 'Tokyo', country: 'Japan', countryCode: 'JP', postalCode: '100-0001', ...HUB_COORDINATES.Tokyo },
  ];

  return entries
    .filter((entry) => {
      if (country && entry.country.toLowerCase() !== country.toLowerCase()) return false;
      return (
        entry.city.toLowerCase().includes(q) ||
        entry.state.toLowerCase().includes(q) ||
        entry.postalCode.toLowerCase().includes(q)
      );
    })
    .slice(0, 6)
    .map((entry, idx) => ({
      id: `local-${entry.hubCode}-${idx}`,
      formatted: `${entry.city}, ${entry.state}, ${entry.country}`,
      label: entry.city,
      secondary: `${entry.state}, ${entry.country}`,
      city: entry.city,
      state: entry.state,
      country: entry.country,
      countryCode: entry.countryCode,
      postalCode: entry.postalCode,
      line1: '',
      lat: entry.lat,
      lon: entry.lon,
      resultType: 'city',
      source: 'catalog',
    }));
}

function normalizeGeoapifyFeature(item, idx = 0) {
  const lat = Number(item.lat);
  const lon = Number(item.lon);
  if (!isValidCoordinates(lat, lon)) return null;

  const city = item.city || item.town || item.village || item.county || item.state_district || item.name || '';
  const state = item.state || item.region || item.county || '';
  const country = item.country || '';
  const line1 =
    item.address_line1 && item.address_line1 !== city
      ? item.address_line1
      : [item.housenumber, item.street].filter(Boolean).join(' ') || item.suburb || '';
  const label = item.address_line1 || city || item.formatted || '';
  const secondary = [city && city !== label ? city : '', state, country].filter(Boolean).join(', ');

  return {
    id: item.place_id || `geo-${lat.toFixed(4)}-${lon.toFixed(4)}-${idx}`,
    formatted: item.formatted || [label, secondary].filter(Boolean).join(', '),
    label,
    secondary,
    city,
    state,
    country,
    countryCode: (item.country_code || '').toUpperCase(),
    postalCode: item.postcode || '',
    line1,
    lat: Number(lat.toFixed(6)),
    lon: Number(lon.toFixed(6)),
    resultType: item.result_type || 'city',
    source: 'geoapify',
  };
}

export async function fetchWithTimeout(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function autocompletePlaces({ text = '', country = '', type = 'city', limit = 6 }) {
  const cleanText = String(text || '').trim().slice(0, 120);
  if (cleanText.length < 2) {
    return { suggestions: [], source: 'empty', configured: hasGeoapifyKey() };
  }

  const cleanCountry = String(country || '').trim().slice(0, 60);
  const safeType = type === 'address' ? '' : 'city';
  const safeLimit = Math.max(1, Math.min(8, Number(limit) || 6));

  const cacheKey = `${cleanText.toLowerCase()}|${cleanCountry.toLowerCase()}|${safeType}|${safeLimit}`;
  const cached = autocompleteCache.get(cacheKey);
  if (cached) return cached;

  if (!hasGeoapifyKey()) {
    const fallback = {
      suggestions: buildFallbackSuggestions(cleanText, cleanCountry),
      source: 'catalog',
      configured: false,
    };
    return fallback;
  }

  const params = new URLSearchParams({
    text: cleanText,
    format: 'json',
    limit: String(safeLimit),
    lang: 'en',
    apiKey: env.GEOAPIFY_API_KEY,
  });
  if (safeType) params.set('type', safeType);

  const countryCode = COUNTRY_NAME_TO_CODE[cleanCountry];
  if (countryCode) {
    params.set('filter', `countrycode:${countryCode}`);
  }

  try {
    const url = `https://api.geoapify.com/v1/geocode/autocomplete?${params.toString()}`;
    const response = await fetchWithTimeout(url, 7000);
    if (!response.ok) {
      throw new Error(`Geoapify autocomplete returned ${response.status}`);
    }
    const payload = await response.json();
    const suggestions = (Array.isArray(payload?.results) ? payload.results : [])
      .map((item, idx) => normalizeGeoapifyFeature(item, idx))
      .filter(Boolean);

    const result = {
      suggestions,
      source: 'geoapify',
      configured: true,
    };
    autocompleteCache.set(cacheKey, result);
    return result;
  } catch (err) {
    console.warn('[Geoapify Autocomplete Fallback]', err?.message || err);
    return {
      suggestions: buildFallbackSuggestions(cleanText, cleanCountry),
      source: 'catalog',
      configured: true,
    };
  }
}

export async function geocodePlace({ city = '', state = '', country = 'India', postalCode = '', coordinates = null }) {
  const validDirect = sanitizeCoordinates(coordinates);
  const cleanCity = String(city || '').trim();
  const cleanState = String(state || '').trim();
  const cleanCountry = String(country || 'India').trim() || 'India';

  if (validDirect) {
    return {
      name: cleanCity || cleanCountry || 'Location',
      lat: validDirect.lat,
      lon: validDirect.lon,
      hubCode: hubCodeForCity(cleanCity, cleanCountry),
      source: 'saved',
    };
  }

  const queryParts = [cleanCity, cleanState, postalCode ? '' : '', cleanCountry].filter(Boolean);
  const text = queryParts.join(', ');
  const cacheKey = `${cleanCity.toLowerCase()}|${cleanState.toLowerCase()}|${cleanCountry.toLowerCase()}`;
  const cached = geocodeCache.get(cacheKey);
  if (cached) return cached;

  if (hasGeoapifyKey() && text.length >= 2) {
    const params = new URLSearchParams({
      text,
      format: 'json',
      limit: '1',
      lang: 'en',
      apiKey: env.GEOAPIFY_API_KEY,
    });
    const countryCode = COUNTRY_NAME_TO_CODE[cleanCountry];
    if (countryCode) {
      params.set('filter', `countrycode:${countryCode}`);
    }

    try {
      const url = `https://api.geoapify.com/v1/geocode/search?${params.toString()}`;
      const response = await fetchWithTimeout(url, 7000);
      if (response.ok) {
        const data = await response.json();
        const first = data?.results?.[0];
        if (first && isValidCoordinates(Number(first.lat), Number(first.lon))) {
          const resolved = {
            name: cleanCity || first.city || first.name || cleanCountry,
            lat: Number(Number(first.lat).toFixed(6)),
            lon: Number(Number(first.lon).toFixed(6)),
            hubCode: hubCodeForCity(cleanCity || first.city, cleanCountry),
            source: 'geoapify',
          };
          geocodeCache.set(cacheKey, resolved);
          return resolved;
        }
      }
    } catch (err) {
      console.warn('[Geoapify Geocode Fallback]', err?.message || err);
    }
  }

  const fallback = resolveHubCoords(cleanCity, cleanCountry);
  return {
    name: cleanCity || fallback.name,
    lat: fallback.lat,
    lon: fallback.lon,
    hubCode: fallback.hubCode,
    source: 'catalog',
  };
}

function extractRoadPolyline(geojsonFeature) {
  const geometry = geojsonFeature?.geometry;
  if (!geometry?.coordinates) return [];

  const coords = [];
  if (geometry.type === 'MultiLineString') {
    for (const seg of geometry.coordinates) {
      if (Array.isArray(seg)) {
        for (const pt of seg) {
          if (Array.isArray(pt) && pt.length >= 2 && isValidCoordinates(Number(pt[1]), Number(pt[0]))) {
            coords.push([Number(Number(pt[1]).toFixed(5)), Number(Number(pt[0]).toFixed(5))]);
          }
        }
      }
    }
  } else if (geometry.type === 'LineString') {
    for (const pt of geometry.coordinates) {
      if (Array.isArray(pt) && pt.length >= 2 && isValidCoordinates(Number(pt[1]), Number(pt[0]))) {
        coords.push([Number(Number(pt[1]).toFixed(5)), Number(Number(pt[0]).toFixed(5))]);
      }
    }
  }

  // Downsample gently if very dense so payload stays lightweight
  if (coords.length > 350) {
    const step = Math.ceil(coords.length / 320);
    const reduced = coords.filter((_, idx) => idx === 0 || idx === coords.length - 1 || idx % step === 0);
    return reduced;
  }
  return coords;
}

export async function resolveLiveRoute({ origin = {}, destination = {}, serviceType = 'Express' }) {
  const originCountry = String(origin.country || 'India').trim() || 'India';
  const destCountry = String(destination.country || 'India').trim() || 'India';
  const isInternational =
    originCountry !== 'India' ||
    destCountry !== 'India' ||
    String(serviceType || '').startsWith('International');

  const mode =
    serviceType === 'International Sea'
      ? 'sea'
      : serviceType === 'International Air' || serviceType === 'Priority Air'
        ? 'air'
        : 'road';

  const startKey = `${(origin.city || '').toLowerCase()},${originCountry.toLowerCase()},${origin.coordinates?.lat || ''},${origin.coordinates?.lon || ''}`;
  const endKey = `${(destination.city || '').toLowerCase()},${destCountry.toLowerCase()},${destination.coordinates?.lat || ''},${destination.coordinates?.lon || ''}`;
  const cacheKey = `${startKey}=>${endKey}|${serviceType}`;
  const cached = routeCache.get(cacheKey);
  if (cached) return cached;

  const [start, end] = await Promise.all([
    geocodePlace({
      city: origin.city,
      state: origin.state,
      country: originCountry,
      postalCode: origin.postalCode,
      coordinates: origin.coordinates,
    }),
    geocodePlace({
      city: destination.city,
      state: destination.state,
      country: destCountry,
      postalCode: destination.postalCode,
      coordinates: destination.coordinates,
    }),
  ]);

  const fallbackMeta = buildRouteWaypoints(
    { ...origin, country: originCountry },
    { ...destination, country: destCountry },
    serviceType
  );

  // Domestic route: try real Geoapify driving route first
  if (!isInternational && hasGeoapifyKey()) {
    try {
      const waypointsParam = `${start.lat},${start.lon}|${end.lat},${end.lon}`;
      const params = new URLSearchParams({
        waypoints: waypointsParam,
        mode: 'drive',
        format: 'geojson',
        apiKey: env.GEOAPIFY_API_KEY,
      });
      const url = `https://api.geoapify.com/v1/routing?${params.toString()}`;
      const response = await fetchWithTimeout(url, 9000);
      if (response.ok) {
        const data = await response.json();
        const feature = data?.features?.[0];
        const path = extractRoadPolyline(feature);
        if (path.length >= 2) {
          const distanceMeters = Number(feature?.properties?.distance) || 0;
          const timeSeconds = Number(feature?.properties?.time) || 0;
          const totalDistanceKm = Math.max(
            1,
            distanceMeters > 0 ? Math.round(distanceMeters / 1000) : haversineDistanceKm(start, end)
          );
          const durationMinutes = timeSeconds > 0 ? Math.round(timeSeconds / 60) : null;

          const result = {
            isInternational: false,
            mode,
            routeType: 'road',
            configured: true,
            source: 'geoapify-routing',
            totalDistanceKm,
            durationMinutes,
            waypoints: [
              { ...start, role: 'origin' },
              { ...end, role: 'destination' },
            ],
            path,
          };
          routeCache.set(cacheKey, result);
          return result;
        }
      }
    } catch (err) {
      console.warn('[Geoapify Routing Fallback]', err?.message || err);
    }
  }

  // International air/sea arc (or graceful fallback when key missing/routing unavailable)
  const waypoints = [{ ...start, role: 'origin' }];
  if (isInternational) {
    const gateway = fallbackMeta.waypoints.find((wp) => wp.role === 'hub');
    const directKm = haversineDistanceKm(start, end);
    const viaGatewayKm = gateway
      ? haversineDistanceKm(start, gateway) + haversineDistanceKm(gateway, end)
      : Infinity;
    if (
      gateway &&
      haversineDistanceKm(start, gateway) > 250 &&
      haversineDistanceKm(end, gateway) > 250 &&
      viaGatewayKm <= directKm * 1.45
    ) {
      waypoints.push(gateway);
    }
  }
  waypoints.push({ ...end, role: 'destination' });

  let path = [];
  let totalDistanceKm = 0;
  for (let i = 1; i < waypoints.length; i++) {
    const seg = buildGeodesicArc(waypoints[i - 1], waypoints[i], 40);
    if (i > 1 && seg.length > 0) seg.shift();
    path = path.concat(seg);
    totalDistanceKm += haversineDistanceKm(waypoints[i - 1], waypoints[i]);
  }
  totalDistanceKm = Math.max(1, totalDistanceKm);

  const result = {
    isInternational,
    mode,
    routeType: 'arc',
    configured: hasGeoapifyKey(),
    source:
      start.source === 'geoapify' || end.source === 'geoapify' || start.source === 'saved' || end.source === 'saved'
        ? 'geoapify-arc'
        : 'catalog-arc',
    totalDistanceKm,
    durationMinutes: null,
    waypoints,
    path,
  };
  routeCache.set(cacheKey, result);
  return result;
}

export async function fetchTileBuffer({ style, z, x, y, retina = false }) {
  if (!hasGeoapifyKey()) {
    return { status: 503, error: 'GEOAPIFY_API_KEY is not configured.' };
  }
  if (!ALLOWED_MAP_STYLES.has(style)) {
    return { status: 400, error: 'Unsupported map style.' };
  }

  const zi = Number(z);
  const xi = Number(x);
  const yi = Number(y);
  if (
    !Number.isInteger(zi) ||
    !Number.isInteger(xi) ||
    !Number.isInteger(yi) ||
    zi < 0 ||
    zi > 20
  ) {
    return { status: 400, error: 'Invalid tile coordinates.' };
  }
  const maxIndex = 2 ** zi;
  if (xi < 0 || xi >= maxIndex || yi < 0 || yi >= maxIndex) {
    return { status: 400, error: 'Tile coordinates out of bounds.' };
  }

  const suffix = retina ? '@2x' : '';
  const cacheKey = `${style}:${zi}:${xi}:${yi}${suffix}`;
  const cached = tileCache.get(cacheKey);
  if (cached) {
    return { status: 200, buffer: cached, contentType: 'image/png', cacheHit: true };
  }

  const url = `https://maps.geoapify.com/v1/tile/${style}/${zi}/${xi}/${yi}${suffix}.png?apiKey=${encodeURIComponent(env.GEOAPIFY_API_KEY)}`;
  try {
    const response = await fetchWithTimeout(url, 8000);
    if (!response.ok) {
      return { status: response.status === 429 ? 429 : 502, error: 'Failed to load map tile.' };
    }
    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    tileCache.set(cacheKey, buffer);
    return { status: 200, buffer, contentType: response.headers.get('content-type') || 'image/png' };
  } catch (err) {
    console.warn('[Geoapify Tile Error]', err?.message || err);
    return { status: 502, error: 'Map tile service temporarily unavailable.' };
  }
}
