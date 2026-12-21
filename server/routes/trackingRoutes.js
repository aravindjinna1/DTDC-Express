import express from 'express';
import { trackShipment } from '../controllers/trackingController.js';

const router = express.Router();

router.get('/:trackingId', trackShipment);

export default router;
