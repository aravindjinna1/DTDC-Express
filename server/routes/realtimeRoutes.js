import express from 'express';
import { addRealtimeClient, getRealtimeClientCount } from '../services/realtimeService.js';

const router = express.Router();

router.get('/stream', addRealtimeClient);
router.get('/status', (_req, res) => {
  res.json({ activeConnections: getRealtimeClientCount() });
});

export default router;
