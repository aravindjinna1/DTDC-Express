import express from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  cancelShipment,
  createBulkShipments,
  createShipment,
  getQuote,
  getServiceability,
  getShipmentById,
  listMyShipments,
  rescheduleShipment,
  updateDeliveryPreferences,
} from '../controllers/shipmentController.js';

const router = express.Router();

router.get('/serviceability', getServiceability);
router.post('/quote', getQuote);
router.post('/', authenticate, requireRole('customer', 'admin'), createShipment);
router.post('/bulk', authenticate, requireRole('customer', 'admin'), createBulkShipments);
router.get('/my', authenticate, listMyShipments);
router.patch('/:id/reschedule', authenticate, rescheduleShipment);
router.patch('/:id/delivery-preferences', authenticate, updateDeliveryPreferences);
router.post('/:id/cancel', authenticate, cancelShipment);
router.get('/:id', authenticate, getShipmentById);

export default router;
