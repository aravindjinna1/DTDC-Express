import express from 'express';
import { optionalAuthenticate } from '../middleware/auth.js';
import { getTrackingQr, trackShipment } from '../controllers/trackingController.js';

const router = express.Router();

router.get('/:trackingId/qr', getTrackingQr);
router.get('/:trackingId', optionalAuthenticate, trackShipment);

export default router;
