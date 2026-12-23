import mongoose from 'mongoose';
import { Shipment, ShipmentAssignment, TrackingEvent } from '../models/index.js';
import { safeText } from '../middleware/auth.js';
import { createShipmentNotification } from '../services/notificationService.js';
import { broadcastEvent } from '../services/realtimeService.js';
import { dispatchWebhooks } from '../services/webhookService.js';
import { isValidStatusTransition, SHIPMENT_STATUSES } from '../shared/shippingRules.js';

const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;

function sanitizePhotoDataUrl(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > 700000) {
    throw new Error('Proof of delivery image exceeds the 500 KB upload limit.');
  }
  if (!SAFE_IMAGE_DATA_URL_RE.test(trimmed)) {
    throw new Error('Proof of delivery photo must be a PNG, JPEG, or WebP image.');
  }
  return trimmed;
}

export async function listQueue(req, res, next) {
  try {
    const status = safeText(req.query.status, 40);
    const search = safeText(req.query.search, 80);

    let shipmentFilter = {};
    if (req.user.role === 'staff') {
      const assignedIds = await ShipmentAssignment.find({ staffId: req.user._id })
        .distinct('shipmentId');
      const allAssignedIds = await ShipmentAssignment.distinct('shipmentId');
      shipmentFilter.$or = [
        { _id: { $in: assignedIds } },
        { _id: { $nin: allAssignedIds } },
      ];
    }

    if (status && status !== 'All' && SHIPMENT_STATUSES.includes(status)) {
      shipmentFilter.currentStatus = status;
    }

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const searchCond = {
        $or: [
          { trackingId: { $regex: escaped, $options: 'i' } },
          { 'pickupAddress.city': { $regex: escaped, $options: 'i' } },
          { 'deliveryAddress.city': { $regex: escaped, $options: 'i' } },
        ],
      };
      shipmentFilter = Object.keys(shipmentFilter).length
        ? { $and: [shipmentFilter, searchCond] }
        : searchCond;
    }

    const shipments = await Shipment.find(shipmentFilter)
      .sort({ updatedAt: -1 })
      .limit(100)
      .lean();

    const shipmentIds = shipments.map((s) => s._id);
    const events = await TrackingEvent.find({ shipmentId: { $in: shipmentIds } })
      .sort({ eventAt: 1 })
      .lean();

    const eventsByShipment = new Map();
    for (const ev of events) {
      const key = String(ev.shipmentId);
      if (!eventsByShipment.has(key)) eventsByShipment.set(key, []);
      eventsByShipment.get(key).push(ev);
    }

    const enriched = shipments.map((s) => ({
      ...s,
      events: eventsByShipment.get(String(s._id)) || [],
    }));

    res.json({ shipments: enriched });
  } catch (err) {
    next(err);
  }
}

export async function addTrackingEvent(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid shipment identifier.' });
    }
    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) {
      return res.status(404).json({ error: 'Shipment not found.' });
    }

    const nextStatus = safeText(req.body?.status, 40) || shipment.currentStatus;
    const location = safeText(req.body?.location, 120);
    const hubCode = safeText(req.body?.hubCode, 24).toUpperCase();
    const remarks = safeText(req.body?.remarks, 300);

    if (!location) {
      return res.status(400).json({ error: 'Hub or checkpoint location is required.' });
    }

    if (nextStatus !== shipment.currentStatus) {
      if (!isValidStatusTransition(shipment.currentStatus, nextStatus)) {
        return res.status(400).json({
          error: `Cannot transition shipment directly from "${shipment.currentStatus}" to "${nextStatus}".`,
        });
      }
      shipment.currentStatus = nextStatus;
      await shipment.save();
    }

    const event = await TrackingEvent.create({
      shipmentId: shipment._id,
      status: nextStatus,
      location,
      hubCode,
      remarks: remarks || `Milestone recorded at ${location}.`,
      updatedBy: req.user._id,
      eventAt: new Date(),
    });

    await ShipmentAssignment.updateMany(
      { shipmentId: shipment._id },
      { $set: { assignmentStatus: nextStatus === 'Delivered' ? 'Completed' : 'In Progress' } }
    );

    await createShipmentNotification({
      userId: shipment.customerId,
      shipment,
      status: nextStatus,
      title: `${shipment.trackingId} · ${nextStatus}`,
      message: `${location}${remarks ? ` — ${remarks}` : ''}`,
    });

    const events = await TrackingEvent.find({ shipmentId: shipment._id }).sort({ eventAt: 1 }).lean();
    broadcastEvent('shipment_updated', { trackingId: shipment.trackingId, status: nextStatus, location });
    dispatchWebhooks('shipment.status_updated', { trackingId: shipment.trackingId, status: nextStatus, location }, shipment.customerId);
    res.status(201).json({ shipment, event, events });
  } catch (err) {
    next(err);
  }
}

export async function updateShipmentStatus(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid shipment identifier.' });
    }
    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) {
      return res.status(404).json({ error: 'Shipment not found.' });
    }

    const nextStatus = safeText(req.body?.status, 40);
    const location = safeText(req.body?.location, 120) || `${shipment.deliveryAddress.city} Operations Hub`;
    const hubCode = safeText(req.body?.hubCode, 24).toUpperCase();
    const remarks = safeText(req.body?.remarks, 300);

    if (!isValidStatusTransition(shipment.currentStatus, nextStatus)) {
      return res.status(400).json({
        error: `Invalid status transition from "${shipment.currentStatus}" to "${nextStatus}".`,
      });
    }

    shipment.currentStatus = nextStatus;
    await shipment.save();

    const event = await TrackingEvent.create({
      shipmentId: shipment._id,
      status: nextStatus,
      location,
      hubCode,
      remarks: remarks || `Shipment moved to ${nextStatus}.`,
      updatedBy: req.user._id,
      eventAt: new Date(),
    });

    await ShipmentAssignment.updateMany(
      { shipmentId: shipment._id },
      { $set: { assignmentStatus: nextStatus === 'Delivered' ? 'Completed' : 'In Progress' } }
    );

    await createShipmentNotification({
      userId: shipment.customerId,
      shipment,
      status: nextStatus,
      title: `${shipment.trackingId} · ${nextStatus}`,
      message: `${location}${remarks ? ` — ${remarks}` : ''}`,
    });

    const events = await TrackingEvent.find({ shipmentId: shipment._id }).sort({ eventAt: 1 }).lean();
    broadcastEvent('shipment_updated', { trackingId: shipment.trackingId, status: nextStatus, location });
    dispatchWebhooks('shipment.status_updated', { trackingId: shipment.trackingId, status: nextStatus, location }, shipment.customerId);
    res.json({ shipment, event, events });
  } catch (err) {
    next(err);
  }
}

export async function recordDeliveryOutcome(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid shipment identifier.' });
    }
    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) {
      return res.status(404).json({ error: 'Shipment not found.' });
    }

    const outcome = safeText(req.body?.outcome, 40);
    if (!['Delivered', 'Delivery Attempted'].includes(outcome)) {
      return res.status(400).json({ error: 'Outcome must be either "Delivered" or "Delivery Attempted".' });
    }

    if (!isValidStatusTransition(shipment.currentStatus, outcome)) {
      return res.status(400).json({
        error: `Shipment in "${shipment.currentStatus}" status must reach "Out for Delivery" before recording "${outcome}".`,
      });
    }

    const recipientOrNote = safeText(req.body?.recipientName, 100);
    const confirmationCode = safeText(req.body?.confirmationCode, 24);
    const remarks = safeText(req.body?.remarks, 300);
    const location = safeText(req.body?.location, 120) || `${shipment.deliveryAddress.city} Delivery Point`;

    let photoDataUrl = '';
    if (req.body?.photoDataUrl) {
      try {
        photoDataUrl = sanitizePhotoDataUrl(req.body.photoDataUrl);
      } catch (imgErr) {
        return res.status(400).json({ error: imgErr.message });
      }
    }

    const formattedRemarks =
      outcome === 'Delivered'
        ? `Delivered${recipientOrNote ? ` (Received by ${recipientOrNote})` : ''}${
            confirmationCode ? ` [Code: ${confirmationCode}]` : ''
          }.${remarks ? ` ${remarks}` : ''}`
        : `Delivery attempted — ${remarks || 'Recipient unavailable; re-attempt scheduled.'}`;

    shipment.currentStatus = outcome;
    if (outcome === 'Delivered') {
      shipment.proofOfDelivery = {
        recipientName: recipientOrNote || shipment.deliveryAddress.contactName,
        confirmationCode: confirmationCode || 'POD-SIG',
        notes: remarks,
        photoDataUrl,
        capturedAt: new Date(),
        capturedBy: req.user._id,
      };
    }
    await shipment.save();

    const event = await TrackingEvent.create({
      shipmentId: shipment._id,
      status: outcome,
      location,
      hubCode: `${shipment.deliveryAddress.city.slice(0, 3).toUpperCase()}-DLV`,
      remarks: formattedRemarks,
      updatedBy: req.user._id,
      eventAt: req.body?.timestamp ? new Date(req.body.timestamp) : new Date(),
    });

    await ShipmentAssignment.updateMany(
      { shipmentId: shipment._id },
      { $set: { assignmentStatus: outcome === 'Delivered' ? 'Completed' : 'In Progress' } }
    );

    await createShipmentNotification({
      userId: shipment.customerId,
      shipment,
      status: outcome,
      title:
        outcome === 'Delivered'
          ? `Parcel Delivered · ${shipment.trackingId}`
          : `Delivery Attempted · ${shipment.trackingId}`,
      message: formattedRemarks,
    });

    const events = await TrackingEvent.find({ shipmentId: shipment._id }).sort({ eventAt: 1 }).lean();
    broadcastEvent('shipment_updated', { trackingId: shipment.trackingId, status: outcome, location });
    dispatchWebhooks(
      outcome === 'Delivered' ? 'shipment.delivered' : 'shipment.status_updated',
      { trackingId: shipment.trackingId, status: outcome, location },
      shipment.customerId
    );
    res.json({ shipment, event, events });
  } catch (err) {
    next(err);
  }
}

export async function verifyDeliveryOtp(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid shipment identifier.' });
    }
    const shipment = await Shipment.findById(req.params.id).select('trackingId handoverOtp').lean();
    if (!shipment) {
      return res.status(404).json({ error: 'Shipment not found.' });
    }
    const otp = safeText(req.body?.otp, 12);
    const verified = Boolean(shipment.handoverOtp) && otp === shipment.handoverOtp;
    res.json({
      verified,
      trackingId: shipment.trackingId,
      message: verified
        ? 'Handover OTP matches recipient delivery pass.'
        : 'OTP does not match the recipient delivery pass.',
    });
  } catch (err) {
    next(err);
  }
}
