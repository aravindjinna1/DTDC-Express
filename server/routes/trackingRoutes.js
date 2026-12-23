import express from 'express';
import { getTrackingQr, trackShipment } from '../controllers/trackingController.js';

const router = express.Router();

router.get('/:trackingId/qr', getTrackingQr);
router.get('/:trackingId', trackShipment);

export default router;
