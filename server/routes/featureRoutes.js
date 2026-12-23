import express from 'express';
import { authenticate } from '../middleware/auth.js';
import {
  createApiKey,
  createClaim,
  createRecurringPickup,
  createWebhook,
  deleteRecurringPickup,
  deleteWebhook,
  getHsLookup,
  getSpendAnalytics,
  getWallet,
  listClaims,
  listIntegrations,
  listRecurringPickups,
  postBoxOptimizer,
  postCarbonCompare,
  revokeApiKey,
  runRecurringPickupNow,
  toggleRecurringPickup,
  topUpWallet,
  updateClaimStatus,
} from '../controllers/featureController.js';

const router = express.Router();

// Public calculators & customs helpers
router.post('/box-optimizer', postBoxOptimizer);
router.post('/carbon-compare', postCarbonCompare);
router.get('/customs/hs-lookup', getHsLookup);

// Authenticated customer / staff / admin features
router.use(authenticate);

router.get('/wallet', getWallet);
router.post('/wallet/topup', topUpWallet);
router.get('/analytics/spend', getSpendAnalytics);

router.get('/recurring', listRecurringPickups);
router.post('/recurring', createRecurringPickup);
router.patch('/recurring/:id', toggleRecurringPickup);
router.delete('/recurring/:id', deleteRecurringPickup);
router.post('/recurring/:id/run', runRecurringPickupNow);

router.get('/claims', listClaims);
router.post('/claims', createClaim);
router.patch('/claims/:id', updateClaimStatus);

router.get('/integrations', listIntegrations);
router.post('/integrations/api-keys', createApiKey);
router.delete('/integrations/api-keys/:id', revokeApiKey);
router.post('/integrations/webhooks', createWebhook);
router.delete('/integrations/webhooks/:id', deleteWebhook);

export default router;
