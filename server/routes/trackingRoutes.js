import express from 'express';
import { Shipment, TrackingEvent } from '../models/index.js';
import { safeText } from '../middleware/auth.js';
import { maskPublicShipment } from '../../src/shared/shippingRules.js';

const router = express.Router();

router.get('/:trackingId', async (req, res, next) => {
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

    return res.json({ tracking: maskPublicShipment(shipment, events) });
  } catch (err) {
    next(err);
  }
});

export default router;
