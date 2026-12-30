import QRCode from 'qrcode';
import { Shipment, TrackingEvent } from '../models/index.js';
import { safeText } from '../middleware/auth.js';
import { getActiveOtpStage, maskPublicShipment } from '../shared/shippingRules.js';
import {
  buildRouteWaypoints,
  generateHandoverOtp,
  getShipmentProgressRatio,
} from '../shared/logisticsIntelligence.js';
import { env } from '../config/env.js';

export async function trackShipment(req, res, next) {
  try {
    const trackingId = safeText(req.params.trackingId, 32).toUpperCase();
    if (!trackingId || trackingId.length < 6) {
      return res.status(400).json({ error: 'Please provide a valid tracking ID (for example, DTDC90482174K).' });
    }

    const shipment = await Shipment.findOne({ trackingId });
    if (!shipment) {
      return res.status(404).json({
        error: `No shipment found matching tracking ID ${trackingId}. Please verify the reference and try again.`,
      });
    }

    const activeStage = getActiveOtpStage(shipment.currentStatus);
    let dirty = false;
    if (activeStage === 'pickup' && !shipment.pickupOtp) {
      shipment.pickupOtp = generateHandoverOtp();
      dirty = true;
    } else if (activeStage === 'delivery' && !shipment.handoverOtp) {
      shipment.handoverOtp = generateHandoverOtp();
      dirty = true;
    }
    if (dirty) {
      await shipment.save();
    }

    const events = await TrackingEvent.find({ shipmentId: shipment._id })
      .sort({ eventAt: 1 })
      .lean();

    const route = buildRouteWaypoints(
      shipment.pickupAddress,
      shipment.deliveryAddress,
      shipment.serviceType
    );

    const isOwner = Boolean(req.user && String(shipment.customerId) === String(req.user._id));

    let activeOtp = null;
    if (isOwner && activeStage === 'pickup' && shipment.pickupOtp) {
      activeOtp = {
        stage: 'pickup',
        label: 'Pickup Verification OTP',
        code: shipment.pickupOtp,
        instructions: 'Share this 4-digit OTP with the pickup executive before handing over your parcel.',
      };
    } else if (isOwner && activeStage === 'delivery' && shipment.handoverOtp) {
      activeOtp = {
        stage: 'delivery',
        label: 'Delivery Handover OTP',
        code: shipment.handoverOtp,
        instructions: 'Share this 4-digit OTP with the delivery executive to confirm receipt of your parcel.',
      };
    }

    return res.json({
      tracking: {
        ...maskPublicShipment(shipment.toObject(), events),
        route,
        progressRatio: getShipmentProgressRatio(shipment.currentStatus),
        otpStatus: {
          stage: activeStage,
          required: Boolean(activeStage),
          pickupVerified: Boolean(shipment.pickupVerifiedAt),
          pickupVerifiedAt: shipment.pickupVerifiedAt || null,
          deliveryVerified: Boolean(shipment.deliveryVerifiedAt),
          deliveryVerifiedAt: shipment.deliveryVerifiedAt || null,
          isOwner,
          viewerRole: req.user?.role || 'guest',
        },
        ...(activeOtp ? { activeOtp } : {}),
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
