import express from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  createAddress,
  deleteAddress,
  listAddresses,
  updateAddress,
} from '../controllers/addressController.js';

const router = express.Router();

router.use(authenticate, requireRole('customer', 'admin'));

router.get('/', listAddresses);
router.post('/', createAddress);
router.patch('/:id', updateAddress);
router.delete('/:id', deleteAddress);

export default router;
