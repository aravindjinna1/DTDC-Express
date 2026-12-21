import express from 'express';
import { authenticate } from '../middleware/auth.js';
import {
  changePassword,
  getMe,
  getProfile,
  login,
  register,
  updateProfile,
} from '../controllers/authController.js';

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.get('/me', authenticate, getMe);
router.get('/profile', authenticate, getProfile);
router.patch('/profile', authenticate, updateProfile);
router.patch('/password', authenticate, changePassword);

export default router;
