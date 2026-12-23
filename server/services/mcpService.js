import { RateRule, Shipment, TrackingEvent } from '../models/index.js';
import { safeText } from '../middleware/auth.js';
import {
  calculateShippingQuote,
  checkPostalServiceability,
  determineShippingZone,
  maskPublicShipment,
  PARCEL_TYPES,
  SERVICE_TYPES,
  SUPPORTED_COUNTRIES,
} from '../shared/shippingRules.js';
import {
  buildRouteWaypoints,
  compareCarbonAcrossServices,
  recommendOptimalBox,
} from '../shared/logisticsIntelligence.js';

export const MCP_PROTOCOL_VERSION = '2024-11-05';

export const MCP_SERVER_INFO = Object.freeze({
  name: 'dtdc-express-mcp-server',
  version: '1.0.0',
});

export const MCP_TOOLS = [
  {
    name: 'track_shipment',
    description: 'Look up public tracking milestones and current status for a DTDC tracking ID.',
    inputSchema: {
      type: 'object',
      properties: {
        trackingId: { type: 'string', description: 'Tracking reference (e.g. DTDC90482174K)' },
      },
      required: ['trackingId'],
    },
  },
  {
    name: 'calculate_shipping_quote',
    description: 'Calculate a live domestic or international shipping cost estimate including GST.',
    inputSchema: {
      type: 'object',
      properties: {
        originCity: { type: 'string' },
        originCountry: { type: 'string' },
        destinationCity: { type: 'string' },
        destinationCountry: { type: 'string' },
        weightKg: { type: 'number' },
        serviceType: { type: 'string', enum: SERVICE_TYPES },
        parcelType: { type: 'string', enum: PARCEL_TYPES },
      },
      required: ['originCity', 'destinationCity', 'weightKg'],
    },
  },
  {
    name: 'check_serviceability',
    description: 'Verify postal/PIN code pickup and delivery serviceability for domestic or international routes.',
    inputSchema: {
      type: 'object',
      properties: {
        postalCode: { type: 'string' },
        country: { type: 'string' },
      },
      required: ['postalCode'],
    },
  },
  {
    name: 'compare_carbon_footprint',
    description: 'Compare estimated CO2 emissions across domestic or international shipping tiers for a route.',
    inputSchema: {
      type: 'object',
      properties: {
        originCity: { type: 'string' },
        originCountry: { type: 'string' },
        destinationCity: { type: 'string' },
        destinationCountry: { type: 'string' },
        weightKg: { type: 'number' },
      },
      required: ['originCity', 'destinationCity', 'weightKg'],
    },
  },
  {
    name: 'recommend_optimal_box',
    description: 'Recommend the smallest fitting box preset and compare actual vs volumetric weight.',
    inputSchema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              qty: { type: 'number' },
              lengthCm: { type: 'number' },
              widthCm: { type: 'number' },
              heightCm: { type: 'number' },
              weightKg: { type: 'number' },
            },
          },
        },
      },
      required: ['items'],
    },
  },
];

export const MCP_RESOURCES = [
  {
    uri: 'dtdc://rates/active',
    name: 'Active Rate Rules',
    description: 'Current active domestic and international shipping tariff rules.',
    mimeType: 'application/json',
  },
  {
    uri: 'dtdc://services/catalog',
    name: 'Service & Country Catalog',
    description: 'Supported service tiers, parcel categories, and international destinations.',
    mimeType: 'application/json',
  },
];

export async function callMcpTool(name, args = {}) {
  switch (name) {
    case 'track_shipment': {
      const trackingId = safeText(args.trackingId, 32).toUpperCase();
      if (!trackingId || trackingId.length < 6) {
        return { isError: true, data: { error: 'Please provide a valid tracking ID.' } };
      }
      const shipment = await Shipment.findOne({ trackingId }).lean();
      if (!shipment) {
        return { isError: true, data: { error: `No shipment found for ${trackingId}.` } };
      }
      const events = await TrackingEvent.find({ shipmentId: shipment._id }).sort({ eventAt: 1 }).lean();
      return { isError: false, data: maskPublicShipment(shipment, events) };
    }
    case 'calculate_shipping_quote': {
      const originCity = safeText(args.originCity, 80);
      const destinationCity = safeText(args.destinationCity, 80);
      const originCountry = safeText(args.originCountry, 60) || 'India';
      const destinationCountry = safeText(args.destinationCountry, 60) || 'India';
      const weightKg = Number(args.weightKg);
      const serviceType = safeText(args.serviceType, 40) || 'Express';
      const parcelType = safeText(args.parcelType, 60) || 'General Merchandise';

      if (!originCity || !destinationCity || !Number.isFinite(weightKg) || weightKg <= 0) {
        return { isError: true, data: { error: 'originCity, destinationCity, and positive weightKg are required.' } };
      }
      if (!SERVICE_TYPES.includes(serviceType)) {
        return { isError: true, data: { error: `Unsupported serviceType: ${serviceType}` } };
      }
      if (!PARCEL_TYPES.includes(parcelType)) {
        return { isError: true, data: { error: `Unsupported parcelType: ${parcelType}` } };
      }

      const zone = determineShippingZone(
        { city: originCity, country: originCountry },
        { city: destinationCity, country: destinationCountry }
      );
      const activeRule = await RateRule.findOne({ zone, serviceType, isActive: true })
        .sort({ effectiveFrom: -1, updatedAt: -1 })
        .lean();
      const quote = calculateShippingQuote({
        weightKg,
        dimensions: { lengthCm: 20, widthCm: 15, heightCm: 10 },
        serviceType,
        zone,
        parcelType,
        rateRule: activeRule,
      });
      return { isError: false, data: quote };
    }
    case 'check_serviceability': {
      const postalCode = safeText(args.postalCode, 16);
      const country = safeText(args.country, 60) || 'India';
      if (!postalCode) {
        return { isError: true, data: { error: 'postalCode is required.' } };
      }
      return { isError: false, data: checkPostalServiceability(postalCode, country) };
    }
    case 'compare_carbon_footprint': {
      const originCity = safeText(args.originCity, 80);
      const destinationCity = safeText(args.destinationCity, 80);
      const originCountry = safeText(args.originCountry, 60) || 'India';
      const destinationCountry = safeText(args.destinationCountry, 60) || 'India';
      const weightKg = Number(args.weightKg) || 1;
      const route = buildRouteWaypoints(
        { city: originCity, country: originCountry },
        { city: destinationCity, country: destinationCountry }
      );
      return {
        isError: false,
        data: {
          route,
          comparisons: compareCarbonAcrossServices({
            distanceKm: route.totalDistanceKm,
            weightKg,
            isInternational: route.isInternational,
          }),
        },
      };
    }
    case 'recommend_optimal_box': {
      return { isError: false, data: recommendOptimalBox(args.items || []) };
    }
    default:
      return null;
  }
}

export async function readMcpResource(uri) {
  if (uri === 'dtdc://rates/active') {
    const rates = await RateRule.find({ isActive: true })
      .select('zone serviceType baseCharge perKgCharge minCharge effectiveFrom -_id')
      .sort({ zone: 1, serviceType: 1 })
      .lean();
    return { mimeType: 'application/json', data: { rates } };
  }
  if (uri === 'dtdc://services/catalog') {
    return {
      mimeType: 'application/json',
      data: {
        serviceTypes: SERVICE_TYPES,
        parcelTypes: PARCEL_TYPES,
        countries: SUPPORTED_COUNTRIES,
      },
    };
  }
  return null;
}
