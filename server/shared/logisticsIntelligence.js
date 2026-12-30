// Pure domain intelligence shared by server/ and client/ via @shared/logisticsIntelligence.js

export const HUB_COORDINATES = {
  // India domestic hubs
  Bengaluru: { lat: 12.9716, lon: 77.5946, hubCode: 'BLR-HUB', region: 'India' },
  Bangalore: { lat: 12.9716, lon: 77.5946, hubCode: 'BLR-HUB', region: 'India' },
  Mumbai: { lat: 19.076, lon: 72.8777, hubCode: 'BOM-HUB', region: 'India' },
  'New Delhi': { lat: 28.6139, lon: 77.209, hubCode: 'DEL-HUB', region: 'India' },
  Delhi: { lat: 28.6139, lon: 77.209, hubCode: 'DEL-HUB', region: 'India' },
  Chennai: { lat: 13.0827, lon: 80.2707, hubCode: 'MAA-HUB', region: 'India' },
  Hyderabad: { lat: 17.385, lon: 78.4867, hubCode: 'HYD-HUB', region: 'India' },
  Kolkata: { lat: 22.5726, lon: 88.3639, hubCode: 'CCU-HUB', region: 'India' },
  Pune: { lat: 18.5204, lon: 73.8567, hubCode: 'PNQ-HUB', region: 'India' },
  Ahmedabad: { lat: 23.0225, lon: 72.5714, hubCode: 'AMD-HUB', region: 'India' },
  Jaipur: { lat: 26.9124, lon: 75.7873, hubCode: 'JAI-HUB', region: 'India' },
  Kochi: { lat: 9.9312, lon: 76.2673, hubCode: 'COK-HUB', region: 'India' },
  Chandigarh: { lat: 30.7333, lon: 76.7794, hubCode: 'IXC-HUB', region: 'India' },
  Indore: { lat: 22.7196, lon: 75.8577, hubCode: 'IDR-HUB', region: 'India' },
  Nagpur: { lat: 21.1458, lon: 79.0882, hubCode: 'NAG-HUB', region: 'India' },
  Coimbatore: { lat: 11.0168, lon: 76.9558, hubCode: 'CJB-HUB', region: 'India' },
  // International gateways
  Singapore: { lat: 1.3521, lon: 103.8198, hubCode: 'SIN-PORT', region: 'Global' },
  Dubai: { lat: 25.2048, lon: 55.2708, hubCode: 'DXB-AIR', region: 'Global' },
  London: { lat: 51.5072, lon: -0.1276, hubCode: 'LHR-HUB', region: 'Global' },
  'New York': { lat: 40.7128, lon: -74.006, hubCode: 'JFK-AIR', region: 'Global' },
  Frankfurt: { lat: 50.1109, lon: 8.6821, hubCode: 'FRA-HUB', region: 'Global' },
  Sydney: { lat: -33.8688, lon: 151.2093, hubCode: 'SYD-HUB', region: 'Global' },
  Tokyo: { lat: 35.6762, lon: 139.6503, hubCode: 'NRT-HUB', region: 'Global' },
};

const COUNTRY_FALLBACK_COORDS = {
  India: HUB_COORDINATES.Bengaluru,
  Singapore: HUB_COORDINATES.Singapore,
  'United Arab Emirates': HUB_COORDINATES.Dubai,
  'United Kingdom': HUB_COORDINATES.London,
  'United States': HUB_COORDINATES['New York'],
  Germany: HUB_COORDINATES.Frankfurt,
  Australia: HUB_COORDINATES.Sydney,
  Japan: HUB_COORDINATES.Tokyo,
};

export function resolveHubCoords(city = '', country = 'India') {
  const cleanCity = String(city || '').trim();
  if (HUB_COORDINATES[cleanCity]) {
    return { name: cleanCity, ...HUB_COORDINATES[cleanCity] };
  }
  const lower = cleanCity.toLowerCase();
  const match = Object.keys(HUB_COORDINATES).find(
    (k) => lower.includes(k.toLowerCase()) || k.toLowerCase().includes(lower)
  );
  if (match && lower.length >= 3) {
    return { name: cleanCity || match, ...HUB_COORDINATES[match] };
  }
  const fallback = COUNTRY_FALLBACK_COORDS[country] || HUB_COORDINATES.Nagpur;
  return { name: cleanCity || country || 'Hub', ...fallback };
}

export function haversineDistanceKm(a, b) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h = sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLon * sinLon;
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))));
}

export function buildRouteWaypoints(origin = {}, destination = {}, serviceType = 'Express') {
  const start = resolveHubCoords(origin.city, origin.country);
  const end = resolveHubCoords(destination.city, destination.country);
  const isInternational =
    (origin.country && origin.country !== 'India') ||
    (destination.country && destination.country !== 'India') ||
    serviceType.startsWith('International');

  const waypoints = [{ ...start, role: 'origin' }];

  if (isInternational) {
    // Route via primary air/sea gateway
    const gateway = serviceType === 'International Sea'
      ? { name: 'Chennai Sea Port', ...HUB_COORDINATES.Chennai, hubCode: 'MAA-SEA', role: 'hub' }
      : { name: 'Dubai Int. Gateway', ...HUB_COORDINATES.Dubai, hubCode: 'DXB-INT', role: 'hub' };
    if (
      Math.abs(start.lat - gateway.lat) > 2 &&
      Math.abs(end.lat - gateway.lat) > 2 &&
      end.name !== gateway.name
    ) {
      waypoints.push(gateway);
    }
  } else {
    const dist = haversineDistanceKm(start, end);
    if (dist > 650) {
      waypoints.push({
        name: 'Nagpur Central Hub',
        ...HUB_COORDINATES.Nagpur,
        hubCode: 'NAG-CEN',
        role: 'hub',
      });
    }
  }

  waypoints.push({ ...end, role: 'destination' });

  let totalDistanceKm = 0;
  for (let i = 1; i < waypoints.length; i++) {
    totalDistanceKm += haversineDistanceKm(waypoints[i - 1], waypoints[i]);
  }
  totalDistanceKm = Math.max(12, totalDistanceKm);

  const mode =
    serviceType === 'International Sea'
      ? 'sea'
      : serviceType === 'International Air' || serviceType === 'Priority Air'
        ? 'air'
        : 'road';

  return { isInternational, mode, totalDistanceKm, waypoints };
}

export function getShipmentProgressRatio(status = 'Booked') {
  const map = {
    Booked: 0.06,
    'Pickup Scheduled': 0.14,
    'Picked Up': 0.28,
    'In Transit': 0.62,
    'Out for Delivery': 0.88,
    'Delivery Attempted': 0.84,
    Delivered: 1.0,
    Cancelled: 0,
  };
  return map[status] ?? 0.06;
}

// --- Smart Parcel Packing & Box Optimizer ---
export const STANDARD_BOX_PRESETS = [
  { id: 'mailer-s', name: 'DTDC Mailer Envelope', lengthCm: 24, widthCm: 17, heightCm: 3, maxWeightKg: 0.75, priceDelta: 0 },
  { id: 'box-s', name: 'Small Cube Box (S)', lengthCm: 22, widthCm: 16, heightCm: 12, maxWeightKg: 3, priceDelta: 0 },
  { id: 'box-m', name: 'Standard Parcel Box (M)', lengthCm: 34, widthCm: 24, heightCm: 18, maxWeightKg: 10, priceDelta: 0 },
  { id: 'box-l', name: 'Heavy Freight Carton (L)', lengthCm: 48, widthCm: 36, heightCm: 28, maxWeightKg: 25, priceDelta: 0 },
  { id: 'box-xl', name: 'Export Pallet Crate (XL)', lengthCm: 65, widthCm: 48, heightCm: 40, maxWeightKg: 80, priceDelta: 0 },
];

export function recommendOptimalBox(items = []) {
  const normalized = (Array.isArray(items) ? items : [])
    .map((it) => ({
      name: String(it.name || 'Item').trim(),
      qty: Math.max(1, Number(it.qty) || 1),
      lengthCm: Math.max(1, Number(it.lengthCm) || 10),
      widthCm: Math.max(1, Number(it.widthCm) || 10),
      heightCm: Math.max(1, Number(it.heightCm) || 5),
      weightKg: Math.max(0.05, Number(it.weightKg) || 0.2),
    }));

  if (normalized.length === 0) {
    return {
      recommendedBox: STANDARD_BOX_PRESETS[1],
      actualWeightKg: 1,
      volumetricWeightKg: 0.85,
      billableWeightKg: 1,
      savingsKg: 0,
      utilizationPct: 35,
      itemCount: 0,
      oversized: false,
      advice: 'Add item dimensions to compare actual vs. volumetric weight.',
    };
  }

  let totalWeight = 0;
  let totalVolumeCm3 = 0;
  let maxL = 0;
  let maxW = 0;
  let totalItems = 0;

  for (const item of normalized) {
    totalWeight += item.weightKg * item.qty;
    totalVolumeCm3 += item.lengthCm * item.widthCm * item.heightCm * item.qty;
    totalItems += item.qty;
    const sorted = [item.lengthCm, item.widthCm, item.heightCm].sort((a, b) => b - a);
    if (sorted[0] > maxL) maxL = sorted[0];
    if (sorted[1] > maxW) maxW = sorted[1];
  }

  // Allow 12% protective cushioning margin
  const paddedVolumeCm3 = totalVolumeCm3 * 1.12;
  let chosen = STANDARD_BOX_PRESETS.find((box) => {
    const boxVol = box.lengthCm * box.widthCm * box.heightCm;
    const fitsDims = box.lengthCm >= maxL && box.widthCm >= maxW;
    return boxVol >= paddedVolumeCm3 && box.maxWeightKg >= totalWeight && fitsDims;
  });

  const oversized = !chosen;
  if (!chosen) {
    const side = Math.ceil(Math.cbrt(paddedVolumeCm3));
    chosen = {
      id: 'custom-crate',
      name: 'Custom Reinforced Crate',
      lengthCm: Math.max(maxL + 2, side + 4),
      widthCm: Math.max(maxW + 2, side),
      heightCm: Math.max(12, Math.ceil(paddedVolumeCm3 / Math.max(1, (maxL + 2) * (maxW + 2)))),
      maxWeightKg: Math.max(totalWeight, 100),
    };
  }

  const boxVol = chosen.lengthCm * chosen.widthCm * chosen.heightCm;
  const volumetricWeightKg = Number((boxVol / 5000).toFixed(2));
  const actualWeightKg = Number(totalWeight.toFixed(2));
  const billableWeightKg = Math.max(actualWeightKg, volumetricWeightKg);
  const naiveBoxVol = Math.round(totalVolumeCm3 * 1.6);
  const naiveVolKg = Number((naiveBoxVol / 5000).toFixed(2));
  const savingsKg = Number(Math.max(0, naiveVolKg - billableWeightKg).toFixed(2));
  const utilizationPct = Math.min(99, Math.round((totalVolumeCm3 / boxVol) * 100));

  const advice =
    volumetricWeightKg > actualWeightKg
      ? `Volumetric weight (${volumetricWeightKg} kg) exceeds actual weight (${actualWeightKg} kg). Tightening packaging avoids air-space surcharges.`
      : `Compact pack! Billed on actual weight (${actualWeightKg} kg) with ${utilizationPct}% box utilization.`;

  return {
    recommendedBox: chosen,
    actualWeightKg,
    volumetricWeightKg,
    billableWeightKg,
    savingsKg,
    utilizationPct,
    itemCount: totalItems,
    oversized,
    advice,
  };
}

// --- Carbon Footprint & Eco-Route Comparison ---
// Grams CO2 per tonne-km (DEFRA/GLEC-inspired logistics factors)
const EMISSION_FACTOR_G_PER_TKM = {
  Standard: 96,
  Express: 220,
  'Priority Air': 602,
  'International Air': 602,
  'International Sea': 16,
};

export function calculateCarbonEstimate({ distanceKm = 500, weightKg = 1, serviceType = 'Express' }) {
  const safeDist = Math.max(15, Number(distanceKm) || 500);
  const safeWeight = Math.max(0.1, Number(weightKg) || 1);
  const factor = EMISSION_FACTOR_G_PER_TKM[serviceType] || 220;
  // Minimum parcel allocation of 0.15 kg to keep small parcels realistic
  const tonnes = Math.max(0.0005, safeWeight / 1000);
  const kgCo2 = Number(Math.max(0.08, (tonnes * safeDist * factor) / 1000 + 0.04).toFixed(2));
  const offsetCostInr = Math.max(5, Math.round(kgCo2 * 6));
  const isEco = serviceType === 'International Sea' || serviceType === 'Standard';
  const rating = kgCo2 <= 0.45 ? 'A+' : kgCo2 <= 1.2 ? 'A' : kgCo2 <= 3.0 ? 'B' : 'C';
  return { serviceType, distanceKm: safeDist, kgCo2, offsetCostInr, isEco, rating };
}

export function compareCarbonAcrossServices({ distanceKm = 500, weightKg = 1, isInternational = false }) {
  const tiers = isInternational
    ? ['International Sea', 'International Air']
    : ['Standard', 'Express', 'Priority Air'];
  const estimates = tiers.map((serviceType) =>
    calculateCarbonEstimate({ distanceKm, weightKg, serviceType })
  );
  const highest = Math.max(...estimates.map((e) => e.kgCo2));
  return estimates.map((item) => ({
    ...item,
    savingsPctVsHighest: highest > 0 ? Math.max(0, Math.round(((highest - item.kgCo2) / highest) * 100)) : 0,
  }));
}

// --- Customs & International Document Assistant ---
export const HS_CODE_CATALOG = [
  { code: '4901.99', category: 'Documents', label: 'Printed Books, Brochures & Commercial Papers', dutyHint: '0% (Duty Exempt)' },
  { code: '8517.13', category: 'Electronics', label: 'Smartphones & Cellular Communication Gear', dutyHint: '10–20% (Check destination)' },
  { code: '8471.30', category: 'Electronics', label: 'Laptops & Portable Computing Units', dutyHint: '0–15% (Battery declaration req.)' },
  { code: '6109.10', category: 'Apparel', label: 'Cotton T-Shirts & Knitted Garments', dutyHint: '8–16% (Country of origin req.)' },
  { code: '6204.62', category: 'Apparel', label: 'Woven Trousers & Apparel Samples', dutyHint: '8–14%' },
  { code: '6912.00', category: 'Fragile', label: 'Ceramic Tableware & Decorative Crafts', dutyHint: '6–12% (Double-wall box req.)' },
  { code: '9001.10', category: 'Fragile', label: 'Optical Lenses & Glass Instruments', dutyHint: '5–10% (Shock sensor advised)' },
  { code: '3304.99', category: 'General Merchandise', label: 'Skincare & Non-Aerosol Cosmetics', dutyHint: '6–15% (MSDS may apply)' },
  { code: '0902.40', category: 'General Merchandise', label: 'Packaged Tea, Spices & Dry Goods', dutyHint: '0–10% (Food safety permit)' },
  { code: '9503.00', category: 'General Merchandise', label: 'Toys, Models & Educational Kits', dutyHint: '0–12%' },
];

export const PROHIBITED_ITEMS_CHECKLIST = [
  'No loose lithium-ion batteries, power banks, or damaged cells',
  'No aerosols, perfumes, flammable liquids, or pressurized gases',
  'No currency notes, bearer instruments, bullion, or gemstones',
  'No perishable foods, prescription narcotics, or biological samples',
  'Receiver email/phone and accurate declared value match invoice',
];

export function lookupHsCodes(query = '') {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return HS_CODE_CATALOG;
  return HS_CODE_CATALOG.filter(
    (entry) =>
      entry.code.toLowerCase().includes(q) ||
      entry.category.toLowerCase().includes(q) ||
      entry.label.toLowerCase().includes(q)
  );
}

// --- Insurance & SLA Rules ---
export function calculateInsurancePremium(declaredValue = 0) {
  const val = Number(declaredValue);
  if (!Number.isFinite(val) || val <= 0) return 0;
  // 1.2% of declared value with ₹25 minimum when insured
  return Math.max(25, Math.round(val * 0.012));
}

export const SLA_HOURS_BY_SERVICE = {
  'Priority Air': 36,
  Express: 60,
  Standard: 120,
  'International Air': 120,
  'International Sea': 504,
};

export function computeSlaDueAt(createdAt = new Date(), serviceType = 'Express') {
  const baseMs = new Date(createdAt).getTime();
  const hours = SLA_HOURS_BY_SERVICE[serviceType] || 72;
  return new Date(baseMs + hours * 3600000);
}

export function evaluateSlaStatus(shipment = {}, now = new Date()) {
  if (!shipment) return { status: 'On Time', hoursRemaining: 24, isDelayed: false };
  if (shipment.currentStatus === 'Delivered') {
    return { status: 'Completed', hoursRemaining: 0, isDelayed: false };
  }
  if (shipment.currentStatus === 'Cancelled') {
    return { status: 'Cancelled', hoursRemaining: 0, isDelayed: false };
  }
  const due = shipment.slaDueAt
    ? new Date(shipment.slaDueAt)
    : computeSlaDueAt(shipment.createdAt || now, shipment.serviceType);
  const hoursRemaining = Math.round((due.getTime() - new Date(now).getTime()) / 3600000);
  if (hoursRemaining < 0) {
    return { status: 'Delayed', hoursRemaining, isDelayed: true };
  }
  if (hoursRemaining <= 18) {
    return { status: 'At Risk', hoursRemaining, isDelayed: false };
  }
  return { status: 'On Time', hoursRemaining, isDelayed: false };
}

export function generateHandoverOtp(seed = '') {
  // 4-digit deterministic-safe random OTP without node:crypto for browser compatibility
  const raw = Math.floor(1000 + Math.random() * 9000);
  return seed ? String(raw) : String(raw);
}

// --- Real Map Coordinate & Polyline Geometry Helpers ---
export function isValidCoordinates(lat, lon) {
  return (
    typeof lat === 'number' &&
    typeof lon === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

export function sanitizeCoordinates(raw) {
  if (!raw || typeof raw !== 'object') return undefined;
  const lat = Number(raw.lat);
  const lon = Number(raw.lon);
  if (!isValidCoordinates(lat, lon)) return undefined;
  return { lat: Number(lat.toFixed(6)), lon: Number(lon.toFixed(6)) };
}

export function buildGeodesicArc(start, end, segments = 48) {
  if (!start || !end) return [];
  if (!isValidCoordinates(start.lat, start.lon) || !isValidCoordinates(end.lat, end.lon)) {
    return [];
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const toDeg = (rad) => (rad * 180) / Math.PI;

  const lat1 = toRad(start.lat);
  const lon1 = toRad(start.lon);
  const lat2 = toRad(end.lat);
  const lon2 = toRad(end.lon);

  const cosDelta =
    Math.sin(lat1) * Math.sin(lat2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.cos(lon2 - lon1);
  const delta = Math.acos(Math.max(-1, Math.min(1, cosDelta)));

  if (delta < 1e-6) {
    return [
      [Number(start.lat.toFixed(5)), Number(start.lon.toFixed(5))],
      [Number(end.lat.toFixed(5)), Number(end.lon.toFixed(5))],
    ];
  }

  const sinDelta = Math.sin(delta);
  const count = Math.max(4, Math.min(120, Math.round(segments)));
  const points = [];
  for (let i = 0; i <= count; i++) {
    const f = i / count;
    const A = Math.sin((1 - f) * delta) / sinDelta;
    const B = Math.sin(f * delta) / sinDelta;
    const x = A * Math.cos(lat1) * Math.cos(lon1) + B * Math.cos(lat2) * Math.cos(lon2);
    const y = A * Math.cos(lat1) * Math.sin(lon1) + B * Math.cos(lat2) * Math.sin(lon2);
    const z = A * Math.sin(lat1) + B * Math.sin(lat2);
    const lat = toDeg(Math.atan2(z, Math.hypot(x, y)));
    const lon = toDeg(Math.atan2(y, x));
    points.push([Number(lat.toFixed(5)), Number(lon.toFixed(5))]);
  }
  return points;
}

export function samplePolylineLatLng(points = [], ratio = 0) {
  if (!Array.isArray(points) || points.length === 0) {
    return null;
  }
  if (points.length === 1 || ratio <= 0) {
    return { lat: points[0][0], lon: points[0][1], index: 0 };
  }
  const clamped = Math.max(0, Math.min(1, Number(ratio) || 0));
  if (clamped >= 1) {
    const last = points[points.length - 1];
    return { lat: last[0], lon: last[1], index: points.length - 1 };
  }

  const segLengths = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const dLat = points[i][0] - points[i - 1][0];
    const dLon = points[i][1] - points[i - 1][1];
    const len = Math.hypot(dLat, dLon);
    segLengths.push(len);
    total += len;
  }

  if (total <= 0) {
    return { lat: points[0][0], lon: points[0][1], index: 0 };
  }

  let target = total * clamped;
  for (let i = 0; i < segLengths.length; i++) {
    if (target <= segLengths[i] || i === segLengths.length - 1) {
      const t = segLengths[i] > 0 ? target / segLengths[i] : 0;
      const p0 = points[i];
      const p1 = points[i + 1];
      return {
        lat: p0[0] + (p1[0] - p0[0]) * t,
        lon: p0[1] + (p1[1] - p0[1]) * t,
        index: i,
      };
    }
    target -= segLengths[i];
  }
  const last = points[points.length - 1];
  return { lat: last[0], lon: last[1], index: points.length - 1 };
}

