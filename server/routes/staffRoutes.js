import express from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  addTrackingEvent,
  listQueue,
  recordDeliveryOutcome,
  updateShipmentStatus,
} from '../controllers/staffController.js';

const router = express.Router();

router.use(authenticate, requireRole('staff', 'admin'));

router.get('/shipments', listQueue);
router.post('/shipments/:id/events', addTrackingEvent);
router.patch('/shipments/:id/status', updateShipmentStatus);
router.post('/shipments/:id/delivery-outcome', recordDeliveryOutcome);

export default router;
