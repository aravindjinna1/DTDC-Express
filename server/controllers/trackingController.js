import QRCode from 'qrcode';
import { Shipment, TrackingEvent } from '../models/index.js';
import { safeText } from '../middleware/auth.js';
import { maskPublicShipment } from '../shared/shippingRules.js';
import { buildRouteWaypoints, getShipmentProgressRatio } from '../shared/logisticsIntelligence.js';
import { env } from '../config/env.js';

export async function trackShipment(req, res, next) {
  try {
    const trackingId = safeText(req.params.trackingId, 32).toUpperCase();
    if (!trackingId || trackingId.length < 6) {
      return res.status(400).json({ error: 'Please provide a valid tracking ID (for example, DTDC90482174K).' });
    }

    const shipment = await Shipment.findOne({ trackingId }).lean();
    if (!shipment) {
      return res.status(404).json({
        error: `No shipment found matching tracking ID ${trackingId}. Please verify the reference and try again.`,
      });
    }

    const events = await TrackingEvent.find({ shipmentId: shipment._id })
      .sort({ eventAt: 1 })
      .lean();

    const route = buildRouteWaypoints(
      shipment.pickupAddress,
      shipment.deliveryAddress,
      shipment.serviceType
    );

    return res.json({
      tracking: {
        ...maskPublicShipment(shipment, events),
        route,
        progressRatio: getShipmentProgressRatio(shipment.currentStatus),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getTrackingQr(req, res, next) {
  try {
    const trackingId = safeText(req.params.trackingId, 32).toUpperCase();
    const originHeader = req.get('origin') || env.APP_URL || `http://localhost:${env.PORT}`;
    const shareUrl = `${originHeader.replace(/\/$/, '')}/track/${trackingId}`;
    const qrDataUrl = await QRCode.toDataURL(shareUrl, {
      width: 280,
      margin: 2,
      color: { dark: '#1C1520', light: '#FFFFFF' },
    });
    res.json({ trackingId, shareUrl, qrDataUrl });
  } catch (err) {
    next(err);
  }
}
