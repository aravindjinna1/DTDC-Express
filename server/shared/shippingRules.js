import crypto from 'node:crypto';

export const PARCEL_TYPES = [
  'Documents',
  'Electronics',
  'Apparel',
  'Fragile',
  'General Merchandise',
];

export const DOMESTIC_SERVICE_TYPES = ['Standard', 'Express', 'Priority Air'];
export const INTERNATIONAL_SERVICE_TYPES = ['International Air', 'International Sea'];
export const SERVICE_TYPES = [...DOMESTIC_SERVICE_TYPES, ...INTERNATIONAL_SERVICE_TYPES];

export const ZONES = ['Local', 'Regional', 'Metro-to-Metro', 'National', 'International'];

export const SUPPORTED_COUNTRIES = [
  { name: 'India', code: 'IN', hubCode: 'IN-DOM', gatewayLabel: 'Domestic Network' },
  { name: 'Singapore', code: 'SG', hubCode: 'SIN-PORT', gatewayLabel: 'Singapore Air & Ocean Hub', sampleCity: 'Singapore', sampleState: 'Central Region', samplePostalCode: '018956' },
  { name: 'United Arab Emirates', code: 'AE', hubCode: 'DXB-AIR', gatewayLabel: 'Dubai Air & Jebel Ali Port', sampleCity: 'Dubai', sampleState: 'Dubai', samplePostalCode: '00000' },
  { name: 'United Kingdom', code: 'GB', hubCode: 'LHR-HUB', gatewayLabel: 'London Heathrow & Felixstowe', sampleCity: 'London', sampleState: 'Greater London', samplePostalCode: 'SW1A 1AA' },
  { name: 'United States', code: 'US', hubCode: 'JFK-AIR', gatewayLabel: 'New York JFK & Newark Ocean', sampleCity: 'New York', sampleState: 'NY', samplePostalCode: '10001' },
  { name: 'Germany', code: 'DE', hubCode: 'FRA-HUB', gatewayLabel: 'Frankfurt Air & Hamburg Sea', sampleCity: 'Frankfurt', sampleState: 'Hesse', samplePostalCode: '60311' },
  { name: 'Australia', code: 'AU', hubCode: 'SYD-HUB', gatewayLabel: 'Sydney Air & Port Botany', sampleCity: 'Sydney', sampleState: 'NSW', samplePostalCode: '2000' },
  { name: 'Japan', code: 'JP', hubCode: 'NRT-HUB', gatewayLabel: 'Narita Air & Yokohama Port', sampleCity: 'Tokyo', sampleState: 'Tokyo', samplePostalCode: '100-0001' },
];

export const SHIPMENT_STATUSES = [
  'Booked',
  'Pickup Scheduled',
  'Picked Up',
  'In Transit',
  'Out for Delivery',
  'Delivered',
  'Delivery Attempted',
  'Exception',
  'Cancelled',
];

export const PICKUP_SLOTS = [
  'Morning (09:00 - 12:00)',
  'Afternoon (12:00 - 16:00)',
  'Evening (16:00 - 20:00)',
];

export const ALLOWED_STATUS_TRANSITIONS = {
  Booked: ['Pickup Scheduled', 'Picked Up', 'Exception', 'Cancelled'],
  'Pickup Scheduled': ['Picked Up', 'Exception', 'Cancelled'],
  'Picked Up': ['In Transit', 'Out for Delivery', 'Exception'],
  'In Transit': ['In Transit', 'Out for Delivery', 'Exception'],
  'Out for Delivery': ['Delivered', 'Delivery Attempted', 'Exception'],
  'Delivery Attempted': ['Out for Delivery', 'Delivered', 'Exception'],
  Exception: ['Picked Up', 'In Transit', 'Out for Delivery', 'Delivered'],
  Delivered: [],
  Cancelled: [],
};

export function canCustomerModifyShipment(status) {
  return status === 'Booked' || status === 'Pickup Scheduled';
}

export function getActiveOtpStage(currentStatus) {
  if (currentStatus === 'Booked' || currentStatus === 'Pickup Scheduled') {
    return 'pickup';
  }
  if (currentStatus === 'Out for Delivery' || currentStatus === 'Delivery Attempted') {
    return 'delivery';
  }
  return null;
}

export function getRequiredOtpStage(currentStatus, nextStatus) {
  if (!nextStatus || currentStatus === nextStatus) return null;
  if (
    (currentStatus === 'Booked' || currentStatus === 'Pickup Scheduled') &&
    nextStatus === 'Picked Up'
  ) {
    return 'pickup';
  }
  if (nextStatus === 'Delivered' && currentStatus !== 'Delivered') {
    return 'delivery';
  }
  return null;
}

const METRO_CITIES = new Set([
  'mumbai',
  'delhi',
  'new delhi',
  'bengaluru',
  'bangalore',
  'hyderabad',
  'chennai',
  'kolkata',
  'pune',
  'ahmedabad',
]);

export const DEFAULT_RATE_RULES = [
  { zone: 'Local', serviceType: 'Standard', baseCharge: 55, perKgCharge: 22, minCharge: 65 },
  { zone: 'Local', serviceType: 'Express', baseCharge: 90, perKgCharge: 35, minCharge: 110 },
  { zone: 'Local', serviceType: 'Priority Air', baseCharge: 150, perKgCharge: 55, minCharge: 180 },
  { zone: 'Regional', serviceType: 'Standard', baseCharge: 85, perKgCharge: 32, minCharge: 95 },
  { zone: 'Regional', serviceType: 'Express', baseCharge: 135, perKgCharge: 48, minCharge: 160 },
  { zone: 'Regional', serviceType: 'Priority Air', baseCharge: 210, perKgCharge: 75, minCharge: 240 },
  { zone: 'Metro-to-Metro', serviceType: 'Standard', baseCharge: 110, perKgCharge: 42, minCharge: 130 },
  { zone: 'Metro-to-Metro', serviceType: 'Express', baseCharge: 175, perKgCharge: 65, minCharge: 210 },
  { zone: 'Metro-to-Metro', serviceType: 'Priority Air', baseCharge: 265, perKgCharge: 95, minCharge: 310 },
  { zone: 'National', serviceType: 'Standard', baseCharge: 125, perKgCharge: 50, minCharge: 150 },
  { zone: 'National', serviceType: 'Express', baseCharge: 205, perKgCharge: 78, minCharge: 245 },
  { zone: 'National', serviceType: 'Priority Air', baseCharge: 310, perKgCharge: 115, minCharge: 360 },
  { zone: 'International', serviceType: 'International Air', baseCharge: 1450, perKgCharge: 420, minCharge: 1650 },
  { zone: 'International', serviceType: 'International Sea', baseCharge: 680, perKgCharge: 145, minCharge: 850 },
];

export const SERVICE_ETA_DAYS = {
  Local: { Standard: '1-2 business days', Express: 'Same / Next day', 'Priority Air': 'Same day' },
  Regional: { Standard: '2-3 business days', Express: '1-2 business days', 'Priority Air': 'Next business day' },
  'Metro-to-Metro': { Standard: '3-4 business days', Express: '1-2 business days', 'Priority Air': 'Next business day' },
  National: { Standard: '4-6 business days', Express: '2-3 business days', 'Priority Air': '1-2 business days' },
  International: {
    'International Air': '3-5 business days (Air Cargo)',
    'International Sea': '14-24 days (Ocean Freight)',
    'Priority Air': '3-5 business days (Air Cargo)',
    Express: '4-6 business days',
    Standard: '14-24 days',
  },
};

export function normalizeString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

export function isInternationalCountry(country) {
  const cleaned = normalizeString(country).toLowerCase();
  return Boolean(cleaned) && cleaned !== 'india' && cleaned !== 'in';
}

export function isValidPostalCode(postalCode, country = 'India') {
  const cleaned = normalizeString(postalCode);
  if (isInternationalCountry(country)) {
    return /^[0-9A-Za-z\s-]{3,12}$/.test(cleaned) && /[0-9A-Za-z]{3,}/.test(cleaned);
  }
  return /^[0-9A-Za-z\s-]{4,10}$/.test(cleaned) && /\d{4,}/.test(cleaned);
}

export function isValidStatusTransition(currentStatus, nextStatus) {
  if (!SHIPMENT_STATUSES.includes(currentStatus) || !SHIPMENT_STATUSES.includes(nextStatus)) {
    return false;
  }
  const allowed = ALLOWED_STATUS_TRANSITIONS[currentStatus] || [];
  return allowed.includes(nextStatus);
}

export function determineShippingZone(pickupAddress = {}, deliveryAddress = {}) {
  const fromCountry = normalizeString(pickupAddress.country || 'India').toLowerCase();
  const toCountry = normalizeString(deliveryAddress.country || 'India').toLowerCase();
  if (fromCountry !== toCountry || isInternationalCountry(fromCountry) || isInternationalCountry(toCountry)) {
    return 'International';
  }

  const fromCity = normalizeString(pickupAddress.city).toLowerCase();
  const toCity = normalizeString(deliveryAddress.city).toLowerCase();
  const fromState = normalizeString(pickupAddress.state).toLowerCase();
  const toState = normalizeString(deliveryAddress.state).toLowerCase();
  const fromPin = normalizeString(pickupAddress.postalCode);
  const toPin = normalizeString(deliveryAddress.postalCode);

  if (
    (fromCity && toCity && fromCity === toCity) ||
    (fromPin.length >= 3 && toPin.length >= 3 && fromPin.slice(0, 3) === toPin.slice(0, 3))
  ) {
    return 'Local';
  }
  if (fromState && toState && fromState === toState) {
    return 'Regional';
  }
  if (METRO_CITIES.has(fromCity) && METRO_CITIES.has(toCity)) {
    return 'Metro-to-Metro';
  }
  return 'National';
}

export function computeVolumetricWeightKg(dimensions = {}) {
  const length = Math.max(0, Number(dimensions.lengthCm) || 0);
  const width = Math.max(0, Number(dimensions.widthCm) || 0);
  const height = Math.max(0, Number(dimensions.heightCm) || 0);
  if (length <= 0 || width <= 0 || height <= 0) {
    return 0;
  }
  return Math.round(((length * width * height) / 5000) * 100) / 100;
}

export function calculateShippingQuote({
  weightKg,
  dimensions = {},
  serviceType = 'Express',
  zone = 'National',
  parcelType = 'General Merchandise',
  rateRule = null,
}) {
  const numericWeight = Number(weightKg);
  if (!Number.isFinite(numericWeight) || numericWeight <= 0 || numericWeight > 500) {
    throw new Error('Declared parcel weight must be between 0.1 kg and 500 kg.');
  }
  if (!SERVICE_TYPES.includes(serviceType)) {
    throw new Error('Unsupported service type selected.');
  }
  if (!ZONES.includes(zone)) {
    throw new Error('Unsupported shipping zone.');
  }

  const effectiveService =
    zone === 'International' && !INTERNATIONAL_SERVICE_TYPES.includes(serviceType)
      ? serviceType === 'Standard'
        ? 'International Sea'
        : 'International Air'
      : serviceType;

  const rule =
    rateRule ||
    DEFAULT_RATE_RULES.find((r) => r.zone === zone && r.serviceType === effectiveService) ||
    DEFAULT_RATE_RULES.find((r) => r.zone === zone) ||
    DEFAULT_RATE_RULES[0];

  const volumetricWeightKg = computeVolumetricWeightKg(dimensions);
  const chargeableWeightKg = Math.round(Math.max(numericWeight, volumetricWeightKg) * 100) / 100;
  const billedWeightKg = Math.ceil(chargeableWeightKg * 2) / 2;

  const extraWeight = Math.max(0, billedWeightKg - 0.5);
  const weightCharge = Math.round(extraWeight * rule.perKgCharge);
  const rawBaseSubtotal = Math.max(rule.minCharge, rule.baseCharge + weightCharge);
  const handlingCharge = parcelType === 'Fragile' ? 60 : parcelType === 'Electronics' ? 35 : 0;
  const subtotal = Math.round(rawBaseSubtotal + handlingCharge);
  const gstAmount = Math.round(subtotal * 0.18);
  const totalCharge = subtotal + gstAmount;

  return {
    zone,
    serviceType: effectiveService,
    actualWeightKg: Math.round(numericWeight * 100) / 100,
    volumetricWeightKg,
    chargeableWeightKg,
    billedWeightKg,
    baseCharge: rule.baseCharge,
    weightCharge,
    handlingCharge,
    subtotal,
    gstAmount,
    totalCharge,
    estimatedWindow:
      (SERVICE_ETA_DAYS[zone] && SERVICE_ETA_DAYS[zone][effectiveService]) || '2-4 business days',
  };
}

export function generateTrackingId() {
  const digits = crypto.randomInt(10000000, 99999999).toString();
  const suffixChars = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const suffix = suffixChars[crypto.randomInt(0, suffixChars.length)];
  return `DTDC${digits}${suffix}`;
}

export function maskPostalCode(postalCode) {
  const cleaned = normalizeString(postalCode);
  if (cleaned.length <= 3) return '***';
  return `${cleaned.slice(0, 3)}${'*'.repeat(cleaned.length - 3)}`;
}

export function maskPublicShipment(shipment, events = []) {
  if (!shipment) return null;
  return {
    trackingId: shipment.trackingId,
    currentStatus: shipment.currentStatus,
    serviceType: shipment.serviceType,
    zone: shipment.zone,
    parcelType: shipment.parcelType,
    weightKg: shipment.weightKg,
    pickupSchedule: shipment.pickupSchedule?.date
      ? {
          date: shipment.pickupSchedule.date,
          slot: shipment.pickupSchedule.slot || '',
        }
      : undefined,
    cancellationReason: shipment.currentStatus === 'Cancelled' ? shipment.cancellationReason || '' : undefined,
    estimatedWindow:
      (SERVICE_ETA_DAYS[shipment.zone] && SERVICE_ETA_DAYS[shipment.zone][shipment.serviceType]) ||
      '2-4 business days',
    carbonKg: Number(shipment.carbonKg) || 0,
    slaDueAt: shipment.slaDueAt || undefined,
    deliveryMode: shipment.inTransitPreference?.deliveryMode || 'doorstep',
    pickupHubName: shipment.inTransitPreference?.pickupHubName || '',
    hasCustomsDocs: Boolean(shipment.customsData?.invoiceNumber || shipment.zone === 'International'),
    origin: {
      city: shipment.pickupAddress?.city || '',
      state: shipment.pickupAddress?.state || '',
      country: shipment.pickupAddress?.country || 'India',
      postalCodeMasked: maskPostalCode(shipment.pickupAddress?.postalCode),
    },
    destination: {
      city: shipment.deliveryAddress?.city || '',
      state: shipment.deliveryAddress?.state || '',
      country: shipment.deliveryAddress?.country || 'India',
      postalCodeMasked: maskPostalCode(shipment.deliveryAddress?.postalCode),
    },
    createdAt: shipment.createdAt,
    events: events.map((ev) => ({
      id: ev._id ? String(ev._id) : undefined,
      status: ev.status,
      location: ev.location,
      hubCode: ev.hubCode || '',
      remarks: ev.remarks || '',
      eventAt: ev.eventAt,
    })),
  };
}

const METRO_HUB_MAP = {
  '110': { regionLabel: 'Delhi NCR Metro', hubCode: 'DEL-HUB' },
  '122': { regionLabel: 'Gurugram NCR Metro', hubCode: 'GGN-HUB' },
  '201': { regionLabel: 'Noida NCR Metro', hubCode: 'NOI-HUB' },
  '400': { regionLabel: 'Mumbai Metro', hubCode: 'BOM-HUB' },
  '411': { regionLabel: 'Pune Metro', hubCode: 'PNQ-HUB' },
  '380': { regionLabel: 'Ahmedabad Metro', hubCode: 'AMD-HUB' },
  '500': { regionLabel: 'Hyderabad Metro', hubCode: 'HYD-HUB' },
  '560': { regionLabel: 'Bengaluru Metro', hubCode: 'BLR-HUB' },
  '600': { regionLabel: 'Chennai Metro', hubCode: 'MAA-HUB' },
  '700': { regionLabel: 'Kolkata Metro', hubCode: 'CCU-HUB' },
};

const REMOTE_TWO_DIGIT_PREFIXES = new Set(['17', '19', '37', '74', '79']);

export function checkPostalServiceability(postalCode, country = 'India') {
  const normalizedCountry = normalizeString(country) || 'India';
  const cleaned = normalizeString(postalCode).toUpperCase().replace(/\s+/g, '');

  if (isInternationalCountry(normalizedCountry)) {
    if (!isValidPostalCode(postalCode, normalizedCountry)) {
      return {
        serviceable: false,
        postalCode: cleaned,
        country: normalizedCountry,
        isInternational: true,
        regionLabel: 'Invalid Format',
        hubCode: 'N/A',
        supportedServices: [],
        sameDayPickup: false,
        codAvailable: false,
        message: `Enter a valid destination postal code for ${normalizedCountry}.`,
      };
    }

    const countryMeta = SUPPORTED_COUNTRIES.find(
      (c) => c.name.toLowerCase() === normalizedCountry.toLowerCase()
    );
    const hubCode = countryMeta ? countryMeta.hubCode : 'INT-GW';
    const gatewayLabel = countryMeta ? countryMeta.gatewayLabel : `${normalizedCountry} Air & Ocean Gateway`;

    return {
      serviceable: true,
      postalCode: cleaned,
      country: normalizedCountry,
      isInternational: true,
      regionLabel: gatewayLabel,
      hubCode,
      supportedServices: [...INTERNATIONAL_SERVICE_TYPES],
      sameDayPickup: false,
      codAvailable: false,
      message: `${gatewayLabel} serviceable via International Air Cargo & Ocean Freight.`,
    };
  }

  if (!isValidPostalCode(cleaned, 'India')) {
    return {
      serviceable: false,
      postalCode: cleaned,
      country: 'India',
      isInternational: false,
      regionLabel: 'Invalid Format',
      hubCode: 'N/A',
      supportedServices: [],
      sameDayPickup: false,
      codAvailable: false,
      message: 'Enter a valid 4 to 10 character postal code (e.g. 560038).',
    };
  }

  if (cleaned.startsWith('000') || cleaned.startsWith('999')) {
    return {
      serviceable: false,
      postalCode: cleaned,
      country: 'India',
      isInternational: false,
      regionLabel: 'Outside Service Area',
      hubCode: 'N/A',
      supportedServices: [],
      sameDayPickup: false,
      codAvailable: false,
      message: 'This pin code is outside our active pickup and delivery coverage.',
    };
  }

  const prefix3 = cleaned.slice(0, 3);
  const prefix2 = cleaned.slice(0, 2);

  if (METRO_HUB_MAP[prefix3]) {
    const metro = METRO_HUB_MAP[prefix3];
    return {
      serviceable: true,
      postalCode: cleaned,
      country: 'India',
      isInternational: false,
      regionLabel: metro.regionLabel,
      hubCode: metro.hubCode,
      supportedServices: [...DOMESTIC_SERVICE_TYPES],
      sameDayPickup: true,
      codAvailable: true,
      message: `${metro.regionLabel} serviceable — same-day pickup and Priority Air available.`,
    };
  }

  if (REMOTE_TWO_DIGIT_PREFIXES.has(prefix2)) {
    return {
      serviceable: true,
      postalCode: cleaned,
      country: 'India',
      isInternational: false,
      regionLabel: 'Extended Regional Network',
      hubCode: `REG-${prefix3}`,
      supportedServices: ['Standard', 'Express'],
      sameDayPickup: false,
      codAvailable: true,
      message: 'Serviceable via Standard and Express line-haul (next-day pickup window).',
    };
  }

  return {
    serviceable: true,
    postalCode: cleaned,
    country: 'India',
    isInternational: false,
    regionLabel: 'National Hub Network',
    hubCode: `HUB-${prefix3}`,
    supportedServices: [...DOMESTIC_SERVICE_TYPES],
    sameDayPickup: false,
    codAvailable: true,
    message: 'Serviceable across Standard, Express, and Priority Air networks.',
  };
}

export function getSupportedServicesForRoute(pickupAddress = {}, deliveryAddress = {}) {
  const zone = determineShippingZone(pickupAddress, deliveryAddress);
  if (zone === 'International') {
    return [...INTERNATIONAL_SERVICE_TYPES];
  }
  return [...DOMESTIC_SERVICE_TYPES];
}

export const BULK_CSV_HEADERS = [
  'pickupName',
  'pickupPhone',
  'pickupLine1',
  'pickupCity',
  'pickupState',
  'pickupPostalCode',
  'deliveryName',
  'deliveryPhone',
  'deliveryLine1',
  'deliveryCity',
  'deliveryState',
  'deliveryPostalCode',
  'parcelType',
  'weightKg',
  'lengthCm',
  'widthCm',
  'heightCm',
  'serviceType',
  'pickupDate',
  'pickupSlot',
  'handlingInstructions',
];

export const BULK_CSV_SAMPLE = [
  BULK_CSV_HEADERS.join(','),
  'Aravind Jinna,+91 98450 21490,"42 12th Main Road, Indiranagar",Bengaluru,Karnataka,560038,Ananya Deshmukh,+91 98204 51120,"18 Turner Road, Bandra West",Mumbai,Maharashtra,400050,Electronics,1.5,28,20,12,Express,2026-12-20,Morning (09:00 - 12:00),Handle with care',
  'Aravind Jinna,+91 98450 21490,"42 12th Main Road, Indiranagar",Bengaluru,Karnataka,560038,Vikram Sethi,+91 98112 73901,"74 Jor Bagh Road",New Delhi,Delhi,110003,Documents,0.6,34,25,3,Priority Air,2026-12-20,Afternoon (12:00 - 16:00),Waterproof seal',
].join('\n');

function parseCsvLine(line) {
  const values = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      values.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  values.push(current.trim());
  return values;
}

export function parseBulkShipmentCsv(csvText) {
  const raw = typeof csvText === 'string' ? csvText.trim() : '';
  if (!raw) {
    return {
      validRows: [],
      errors: [{ row: 0, message: 'CSV content is empty. Paste CSV rows or upload a .csv file.' }],
    };
  }

  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length < 2) {
    return {
      validRows: [],
      errors: [{ row: 0, message: 'Include a header row and at least one parcel row.' }],
    };
  }

  const dataLines = lines.slice(1);
  if (dataLines.length > 25) {
    return {
      validRows: [],
      errors: [{ row: 0, message: 'Bulk booking supports up to 25 parcels per upload.' }],
    };
  }

  const rawHeaders = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const requiredColumns = BULK_CSV_HEADERS.slice(0, 18);
  const missingCols = requiredColumns.filter((col) => !rawHeaders.includes(col.toLowerCase()));
  if (missingCols.length > 0) {
    return {
      validRows: [],
      errors: [{ row: 1, message: `Missing required CSV columns: ${missingCols.join(', ')}` }],
    };
  }

  const colIndex = new Map();
  rawHeaders.forEach((h, idx) => colIndex.set(h, idx));
  const getCol = (cells, name) => {
    const idx = colIndex.get(name.toLowerCase());
    return idx === undefined ? '' : normalizeString(cells[idx] || '');
  };

  const validRows = [];
  const errors = [];

  dataLines.forEach((line, idx) => {
    const rowNumber = idx + 2;
    const cells = parseCsvLine(line);
    const rowErrors = [];

    const pickupAddress = {
      contactName: getCol(cells, 'pickupName'),
      phone: getCol(cells, 'pickupPhone'),
      line1: getCol(cells, 'pickupLine1'),
      line2: '',
      city: getCol(cells, 'pickupCity'),
      state: getCol(cells, 'pickupState'),
      postalCode: getCol(cells, 'pickupPostalCode'),
      country: 'India',
    };

    const deliveryAddress = {
      contactName: getCol(cells, 'deliveryName'),
      phone: getCol(cells, 'deliveryPhone'),
      line1: getCol(cells, 'deliveryLine1'),
      line2: '',
      city: getCol(cells, 'deliveryCity'),
      state: getCol(cells, 'deliveryState'),
      postalCode: getCol(cells, 'deliveryPostalCode'),
      country: 'India',
    };

    const parcelType = getCol(cells, 'parcelType');
    const serviceType = getCol(cells, 'serviceType');
    const weightKg = Number(getCol(cells, 'weightKg'));
    const lengthCm = Number(getCol(cells, 'lengthCm'));
    const widthCm = Number(getCol(cells, 'widthCm'));
    const heightCm = Number(getCol(cells, 'heightCm'));
    const pickupDate = getCol(cells, 'pickupDate');
    const pickupSlot = getCol(cells, 'pickupSlot');
    const handlingInstructions = getCol(cells, 'handlingInstructions');

    if (
      !pickupAddress.contactName ||
      !pickupAddress.phone ||
      !pickupAddress.line1 ||
      !pickupAddress.city ||
      !pickupAddress.state ||
      !pickupAddress.postalCode
    ) {
      rowErrors.push('Incomplete pickup address fields');
    }
    if (
      !deliveryAddress.contactName ||
      !deliveryAddress.phone ||
      !deliveryAddress.line1 ||
      !deliveryAddress.city ||
      !deliveryAddress.state ||
      !deliveryAddress.postalCode
    ) {
      rowErrors.push('Incomplete delivery address fields');
    }

    const originCheck = checkPostalServiceability(pickupAddress.postalCode);
    if (!originCheck.serviceable) {
      rowErrors.push(`Origin pin ${pickupAddress.postalCode || 'N/A'} unserviceable`);
    }
    const destCheck = checkPostalServiceability(deliveryAddress.postalCode);
    if (!destCheck.serviceable) {
      rowErrors.push(`Delivery pin ${deliveryAddress.postalCode || 'N/A'} unserviceable`);
    }

    if (!PARCEL_TYPES.includes(parcelType)) {
      rowErrors.push(`Invalid parcelType "${parcelType}"`);
    }
    if (!SERVICE_TYPES.includes(serviceType)) {
      rowErrors.push(`Invalid serviceType "${serviceType}"`);
    } else if (
      (originCheck.serviceable && !originCheck.supportedServices.includes(serviceType)) ||
      (destCheck.serviceable && !destCheck.supportedServices.includes(serviceType))
    ) {
      rowErrors.push(`${serviceType} not supported for selected postal route`);
    }

    if (!Number.isFinite(weightKg) || weightKg < 0.1 || weightKg > 500) {
      rowErrors.push('Weight must be between 0.1 and 500 kg');
    }
    if (
      !Number.isFinite(lengthCm) ||
      lengthCm < 1 ||
      !Number.isFinite(widthCm) ||
      widthCm < 1 ||
      !Number.isFinite(heightCm) ||
      heightCm < 1
    ) {
      rowErrors.push('Dimensions must be positive numbers');
    }
    if (pickupSlot && !PICKUP_SLOTS.includes(pickupSlot)) {
      rowErrors.push(`Invalid pickupSlot "${pickupSlot}"`);
    }

    if (rowErrors.length > 0) {
      errors.push({ row: rowNumber, message: rowErrors.join('; ') });
    } else {
      validRows.push({
        rowNumber,
        pickupAddress,
        deliveryAddress,
        parcelType,
        serviceType,
        weightKg,
        dimensions: { lengthCm, widthCm, heightCm },
        pickupSchedule: {
          date: pickupDate || new Date().toISOString().slice(0, 10),
          slot: pickupSlot || PICKUP_SLOTS[0],
        },
        handlingInstructions,
      });
    }
  });

  return { validRows, errors };
}

