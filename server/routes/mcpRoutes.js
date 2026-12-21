import express from 'express';
import { getMcpManifest, handleMcpRpc } from '../controllers/mcpController.js';

const router = express.Router();

router.get('/', getMcpManifest);
router.post('/', handleMcpRpc);

export default router;
