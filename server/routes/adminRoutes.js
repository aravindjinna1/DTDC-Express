import express from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  createRate,
  createUser,
  getSlaAnalytics,
  listAuditLogs,
  listRates,
  listShipments,
  listUsers,
  overrideShipment,
  updateRate,
  updateUserStatus,
} from '../controllers/adminController.js';

const router = express.Router();

router.use(authenticate, requireRole('admin'));

router.get('/shipments', listShipments);
router.patch('/shipments/:id', overrideShipment);
router.get('/sla-analytics', getSlaAnalytics);
router.get('/rates', listRates);
router.post('/rates', createRate);
router.patch('/rates/:id', updateRate);
router.get('/users', listUsers);
router.post('/users', createUser);
router.patch('/users/:id/status', updateUserStatus);
router.get('/audit-logs', listAuditLogs);

export default router;
