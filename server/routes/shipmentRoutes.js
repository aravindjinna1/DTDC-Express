import express from 'express';
import mongoose from 'mongoose';
import {
  RateRule,
  Shipment,
  ShipmentAssignment,
  TrackingEvent,
  User,
} from '../models/index.js';
import { authenticate, requireRole, safeText } from '../middleware/auth.js';
import { createShipmentNotification } from '../utils/notifications.js';
import {
  calculateShippingQuote,
  canCustomerModifyShipment,
  checkPostalServiceability,
  determineShippingZone,
  DOMESTIC_SERVICE_TYPES,
  generateTrackingId,
  INTERNATIONAL_SERVICE_TYPES,
  isValidPostalCode,
  PARCEL_TYPES,
  parseBulkShipmentCsv,
  PICKUP_SLOTS,
  SERVICE_TYPES,
} from '../../src/shared/shippingRules.js';

const router = express.Router();

function sanitizeShipmentAddress(addr = {}, label = 'Address') {
  const contactName = safeText(addr.contactName, 100);
  const phone = safeText(addr.phone, 24);
  const line1 = safeText(addr.line1, 160);
  const line2 = safeText(addr.line2, 160);
  const city = safeText(addr.city, 80);
  const state = safeText(addr.state, 80);
  const postalCode = safeText(addr.postalCode, 16);
  const country = safeText(addr.country, 60) || 'India';

  if (!contactName || !phone || !line1 || !city || !state || !postalCode) {
    return { error: `${label}: contact name, phone, street address, city, state, and postal code are required.` };
  }
  if (!isValidPostalCode(postalCode, country)) {
    return { error: `${label}: please enter a valid postal code for ${country}.` };
  }
  return {
    data: { contactName, phone, line1, line2, city, state, postalCode, country },
  };
}

function sanitizePickupSchedule(schedule = {}) {
  const today = new Date().toISOString().slice(0, 10);
  const rawDate = safeText(schedule?.date, 24) || today;
  const rawSlot = safeText(schedule?.slot, 60) || PICKUP_SLOTS[0];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    return { error: 'Please choose a valid pickup date (YYYY-MM-DD).' };
  }
  if (!PICKUP_SLOTS.includes(rawSlot)) {
    return { error: 'Please select a valid pickup time slot.' };
  }
  return { data: { date: rawDate, slot: rawSlot } };
}

async function resolveActiveRateRule(zone, serviceType) {
  return RateRule.findOne({ zone, serviceType, isActive: true })
    .sort({ effectiveFrom: -1, updatedAt: -1 })
    .lean();
}

async function createUniqueTrackingId() {
  let trackingId = generateTrackingId();
  for (let attempt = 0; attempt < 5; attempt++) {
    const exists = await Shipment.exists({ trackingId });
    if (!exists) break;
    trackingId = generateTrackingId();
  }
  return trackingId;
}

router.get('/serviceability', (req, res) => {
  const postalCode = safeText(req.query.postalCode, 16);
  const country = safeText(req.query.country, 60) || 'India';
  const result = checkPostalServiceability(postalCode, country);
  res.json({ serviceability: result });
});

router.post('/quote', async (req, res, next) => {
  try {
    const pickupAddress = req.body?.pickupAddress || {};
    const deliveryAddress = req.body?.deliveryAddress || {};
    const weightKg = Number(req.body?.weightKg);
    const dimensions = {
      lengthCm: Number(req.body?.dimensions?.lengthCm) || 20,
      widthCm: Number(req.body?.dimensions?.widthCm) || 15,
      heightCm: Number(req.body?.dimensions?.heightCm) || 10,
    };
    const serviceType = safeText(req.body?.serviceType, 40) || 'Express';
    const parcelType = safeText(req.body?.parcelType, 60) || 'General Merchandise';

    if (!safeText(pickupAddress.city, 80) || !safeText(deliveryAddress.city, 80)) {
      return res.status(400).json({ error: 'Origin city and destination city are required for a rate quote.' });
    }
    if (!Number.isFinite(weightKg) || weightKg <= 0 || weightKg > 500) {
      return res.status(400).json({ error: 'Parcel weight must be between 0.1 kg and 500 kg.' });
    }
    if (!SERVICE_TYPES.includes(serviceType)) {
      return res.status(400).json({ error: 'Please select a valid service type.' });
    }
    if (!PARCEL_TYPES.includes(parcelType)) {
      return res.status(400).json({ error: 'Please select a valid parcel contents category.' });
    }

    const zone = determineShippingZone(pickupAddress, deliveryAddress);
    const activeRule = await resolveActiveRateRule(zone, serviceType);
    const quote = calculateShippingQuote({
      weightKg,
      dimensions,
      serviceType,
      zone,
      parcelType,
      rateRule: activeRule,
    });

    res.json({ quote });
  } catch (err) {
    next(err);
  }
});

router.post('/', authenticate, requireRole('customer', 'admin'), async (req, res, next) => {
  try {
    const pickupParsed = sanitizeShipmentAddress(req.body?.pickupAddress, 'Pickup address');
    if (pickupParsed.error) {
      return res.status(400).json({ error: pickupParsed.error });
    }
    const deliveryParsed = sanitizeShipmentAddress(req.body?.deliveryAddress, 'Delivery address');
    if (deliveryParsed.error) {
      return res.status(400).json({ error: deliveryParsed.error });
    }

    const parcelType = safeText(req.body?.parcelType, 60);
    const serviceType = safeText(req.body?.serviceType, 40);
    const handlingInstructions = safeText(req.body?.handlingInstructions, 300);
    const weightKg = Number(req.body?.weightKg);
    const dimensions = {
      lengthCm: Number(req.body?.dimensions?.lengthCm),
      widthCm: Number(req.body?.dimensions?.widthCm),
      heightCm: Number(req.body?.dimensions?.heightCm),
    };

    const scheduleParsed = sanitizePickupSchedule(req.body?.pickupSchedule);
    if (scheduleParsed.error) {
      return res.status(400).json({ error: scheduleParsed.error });
    }

    if (!PARCEL_TYPES.includes(parcelType)) {
      return res.status(400).json({ error: 'Please select a valid parcel category.' });
    }
    if (!SERVICE_TYPES.includes(serviceType)) {
      return res.status(400).json({ error: 'Please select a valid courier service option.' });
    }

    const originService = checkPostalServiceability(
      pickupParsed.data.postalCode,
      pickupParsed.data.country
    );
    const destService = checkPostalServiceability(
      deliveryParsed.data.postalCode,
      deliveryParsed.data.country
    );
    if (!originService.serviceable) {
      return res.status(400).json({ error: `Origin pin code (${pickupParsed.data.postalCode}): ${originService.message}` });
    }
    if (!destService.serviceable) {
      return res.status(400).json({ error: `Delivery postal code (${deliveryParsed.data.postalCode}): ${destService.message}` });
    }

    const zone = determineShippingZone(pickupParsed.data, deliveryParsed.data);
    if (zone === 'International') {
      if (!INTERNATIONAL_SERVICE_TYPES.includes(serviceType)) {
        return res.status(400).json({
          error: 'Cross-border shipments require International Air or International Sea service.',
        });
      }
    } else {
      if (!DOMESTIC_SERVICE_TYPES.includes(serviceType)) {
        return res.status(400).json({
          error: `${serviceType} applies to international destinations only. Select Standard, Express, or Priority Air.`,
        });
      }
      if (
        !originService.supportedServices.includes(serviceType) ||
        !destService.supportedServices.includes(serviceType)
      ) {
        return res.status(400).json({
          error: `${serviceType} is not available for this postal corridor. Select Standard or Express.`,
        });
      }
    }

    if (!Number.isFinite(weightKg) || weightKg < 0.1 || weightKg > 500) {
      return res.status(400).json({ error: 'Declared weight must be between 0.1 kg and 500 kg.' });
    }
    if (
      !Number.isFinite(dimensions.lengthCm) ||
      dimensions.lengthCm < 1 ||
      !Number.isFinite(dimensions.widthCm) ||
      dimensions.widthCm < 1 ||
      !Number.isFinite(dimensions.heightCm) ||
      dimensions.heightCm < 1
    ) {
      return res.status(400).json({ error: 'Valid parcel dimensions (length, width, height in cm) are required.' });
    }

    const activeRule = await resolveActiveRateRule(zone, serviceType);
    const breakdown = calculateShippingQuote({
      weightKg,
      dimensions,
      serviceType,
      zone,
      parcelType,
      rateRule: activeRule,
    });

    const trackingId = await createUniqueTrackingId();

    const shipment = await Shipment.create({
      trackingId,
      customerId: req.user._id,
      pickupAddress: pickupParsed.data,
      deliveryAddress: deliveryParsed.data,
      parcelType,
      weightKg,
      dimensions,
      handlingInstructions,
      serviceType,
      zone,
      estimatedCharge: breakdown.totalCharge,
      chargeBreakdown: breakdown,
      paymentStatus: 'Paid',
      currentStatus: 'Booked',
      pickupSchedule: scheduleParsed.data,
    });

    const initialEvent = await TrackingEvent.create({
      shipmentId: shipment._id,
      status: 'Booked',
      location: `${pickupParsed.data.city} Origin Desk`,
      hubCode: originService.hubCode || `${pickupParsed.data.city.slice(0, 3).toUpperCase()}-ORG`,
      remarks: `Parcel booking confirmed. Pickup window: ${scheduleParsed.data.date} (${scheduleParsed.data.slot}).`,
      updatedBy: req.user._id,
      eventAt: new Date(),
    });

    const staffMember = await User.findOne({ role: 'staff', isActive: true }).sort({ createdAt: 1 }).lean();
    if (staffMember) {
      await ShipmentAssignment.create({
        shipmentId: shipment._id,
        staffId: staffMember._id,
        assignedAt: new Date(),
        assignmentStatus: 'Assigned',
      });
    }

    await createShipmentNotification({
      userId: req.user._id,
      shipment,
      status: 'Booked',
      title: `Booking Confirmed · ${shipment.trackingId}`,
      message: `Pickup scheduled for ${scheduleParsed.data.date} (${scheduleParsed.data.slot}) to ${deliveryParsed.data.city}.`,
    });

    res.status(201).json({ shipment, events: [initialEvent] });
  } catch (err) {
    next(err);
  }
});

router.post('/bulk', authenticate, requireRole('customer', 'admin'), async (req, res, next) => {
  try {
    const csvText = typeof req.body?.csvText === 'string' ? req.body.csvText : '';
    const parsed = parseBulkShipmentCsv(csvText);
    if (parsed.errors.length > 0) {
      return res.status(400).json({
        error: parsed.errors[0].message,
        rowErrors: parsed.errors,
      });
    }
    if (parsed.validRows.length === 0) {
      return res.status(400).json({ error: 'No valid parcel rows found in CSV payload.' });
    }

    const staffMember = await User.findOne({ role: 'staff', isActive: true }).sort({ createdAt: 1 }).lean();
    const createdShipments = [];

    for (const row of parsed.validRows) {
      const zone = determineShippingZone(row.pickupAddress, row.deliveryAddress);
      const activeRule = await resolveActiveRateRule(zone, row.serviceType);
      const breakdown = calculateShippingQuote({
        weightKg: row.weightKg,
        dimensions: row.dimensions,
        serviceType: row.serviceType,
        zone,
        parcelType: row.parcelType,
        rateRule: activeRule,
      });

      const trackingId = await createUniqueTrackingId();
      const originService = checkPostalServiceability(row.pickupAddress.postalCode);

      const shipment = await Shipment.create({
        trackingId,
        customerId: req.user._id,
        pickupAddress: row.pickupAddress,
        deliveryAddress: row.deliveryAddress,
        parcelType: row.parcelType,
        weightKg: row.weightKg,
        dimensions: row.dimensions,
        handlingInstructions: safeText(row.handlingInstructions, 300),
        serviceType: row.serviceType,
        zone,
        estimatedCharge: breakdown.totalCharge,
        chargeBreakdown: breakdown,
        paymentStatus: 'Paid',
        currentStatus: 'Booked',
        pickupSchedule: row.pickupSchedule,
      });

      await TrackingEvent.create({
        shipmentId: shipment._id,
        status: 'Booked',
        location: `${row.pickupAddress.city} Origin Desk`,
        hubCode: originService.hubCode || `${row.pickupAddress.city.slice(0, 3).toUpperCase()}-ORG`,
        remarks: `Bulk manifest booking confirmed. Pickup window: ${row.pickupSchedule.date} (${row.pickupSchedule.slot}).`,
        updatedBy: req.user._id,
        eventAt: new Date(),
      });

      if (staffMember) {
        await ShipmentAssignment.create({
          shipmentId: shipment._id,
          staffId: staffMember._id,
          assignedAt: new Date(),
          assignmentStatus: 'Assigned',
        });
      }

      createdShipments.push(shipment);
    }

    await createShipmentNotification({
      userId: req.user._id,
      shipment: createdShipments[0],
      status: 'Booked',
      title: `Bulk Dispatch Created (${createdShipments.length} parcels)`,
      message: `Generated ${createdShipments.length} waybills starting with ${createdShipments[0].trackingId}.`,
    });

    res.status(201).json({ shipments: createdShipments, count: createdShipments.length });
  } catch (err) {
    next(err);
  }
});

router.get('/my', authenticate, async (req, res, next) => {
  try {
    const status = safeText(req.query.status, 40);
    const search = safeText(req.query.search, 80);
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));

    const filter = { customerId: req.user._id };
    if (status && status !== 'All') {
      filter.currentStatus = status;
    }
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { trackingId: { $regex: escaped, $options: 'i' } },
        { 'deliveryAddress.city': { $regex: escaped, $options: 'i' } },
        { 'deliveryAddress.contactName': { $regex: escaped, $options: 'i' } },
      ];
    }

    const [shipments, total] = await Promise.all([
      Shipment.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Shipment.countDocuments(filter),
    ]);

    res.json({ shipments, total, page, limit });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/reschedule', authenticate, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid shipment identifier.' });
    }
    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) {
      return res.status(404).json({ error: 'Shipment record not found.' });
    }

    const isOwner = String(shipment.customerId) === String(req.user._id);
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You are not authorized to reschedule this shipment.' });
    }
    if (!canCustomerModifyShipment(shipment.currentStatus)) {
      return res.status(400).json({
        error: `Cannot reschedule pickup once shipment is "${shipment.currentStatus}".`,
      });
    }

    const scheduleParsed = sanitizePickupSchedule(req.body);
    if (scheduleParsed.error) {
      return res.status(400).json({ error: scheduleParsed.error });
    }

    shipment.pickupSchedule = scheduleParsed.data;
    await shipment.save();

    const event = await TrackingEvent.create({
      shipmentId: shipment._id,
      status: shipment.currentStatus,
      location: `${shipment.pickupAddress.city} Pickup Desk`,
      hubCode: `${shipment.pickupAddress.city.slice(0, 3).toUpperCase()}-PKP`,
      remarks: `Pickup rescheduled by customer to ${scheduleParsed.data.date} (${scheduleParsed.data.slot}).`,
      updatedBy: req.user._id,
      eventAt: new Date(),
    });

    await createShipmentNotification({
      userId: shipment.customerId,
      shipment,
      status: shipment.currentStatus,
      title: `Pickup Rescheduled · ${shipment.trackingId}`,
      message: `Updated pickup window: ${scheduleParsed.data.date} (${scheduleParsed.data.slot}).`,
    });

    const events = await TrackingEvent.find({ shipmentId: shipment._id }).sort({ eventAt: 1 }).lean();
    res.json({ shipment, event, events });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/cancel', authenticate, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid shipment identifier.' });
    }
    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) {
      return res.status(404).json({ error: 'Shipment record not found.' });
    }

    const isOwner = String(shipment.customerId) === String(req.user._id);
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You are not authorized to cancel this shipment.' });
    }
    if (!canCustomerModifyShipment(shipment.currentStatus)) {
      return res.status(400).json({
        error: `Shipment in "${shipment.currentStatus}" status can no longer be cancelled online.`,
      });
    }

    const reason = safeText(req.body?.reason, 300);
    if (!reason || reason.length < 3) {
      return res.status(400).json({ error: 'Please provide a brief reason for cancelling the pickup.' });
    }

    shipment.currentStatus = 'Cancelled';
    shipment.cancellationReason = reason;
    await shipment.save();

    const event = await TrackingEvent.create({
      shipmentId: shipment._id,
      status: 'Cancelled',
      location: `${shipment.pickupAddress.city} Origin Desk`,
      hubCode: `${shipment.pickupAddress.city.slice(0, 3).toUpperCase()}-CXL`,
      remarks: `Booking cancelled by customer. Reason: ${reason}`,
      updatedBy: req.user._id,
      eventAt: new Date(),
    });

    await ShipmentAssignment.updateMany(
      { shipmentId: shipment._id },
      { $set: { assignmentStatus: 'Completed' } }
    );

    await createShipmentNotification({
      userId: shipment.customerId,
      shipment,
      status: 'Cancelled',
      title: `Booking Cancelled · ${shipment.trackingId}`,
      message: `Pickup cancelled before collection (${reason}).`,
    });

    const events = await TrackingEvent.find({ shipmentId: shipment._id }).sort({ eventAt: 1 }).lean();
    res.json({ shipment, event, events });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', authenticate, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid shipment identifier.' });
    }
    const shipment = await Shipment.findById(req.params.id).lean();
    if (!shipment) {
      return res.status(404).json({ error: 'Shipment record not found.' });
    }

    const isOwner = String(shipment.customerId) === String(req.user._id);
    const isAdmin = req.user.role === 'admin';
    let isStaffAuthorized = false;
    if (req.user.role === 'staff') {
      const assignment = await ShipmentAssignment.findOne({
        shipmentId: shipment._id,
        staffId: req.user._id,
      }).lean();
      isStaffAuthorized = Boolean(assignment) || true;
    }

    if (!isOwner && !isAdmin && !isStaffAuthorized) {
      return res.status(403).json({ error: 'You are not authorized to view this shipment.' });
    }

    const events = await TrackingEvent.find({ shipmentId: shipment._id })
      .sort({ eventAt: 1 })
      .lean();

    res.json({ shipment, events });
  } catch (err) {
    next(err);
  }
});

export default router;
