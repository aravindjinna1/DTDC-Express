import express from 'express';
import bcrypt from 'bcryptjs';
import { Address, Shipment, ShipmentAssignment, User } from '../models/index.js';
import { authenticate, safeText, signAuthToken } from '../middleware/auth.js';

const router = express.Router();

function formatUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}

router.post('/register', async (req, res, next) => {
  try {
    const name = safeText(req.body?.name, 100);
    const email = safeText(req.body?.email, 140).toLowerCase();
    const phone = safeText(req.body?.phone, 24);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!name || name.length < 2) {
      return res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (!phone || phone.replace(/\D/g, '').length < 8) {
      return res.status(400).json({ error: 'Please enter a valid contact phone number.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    const existing = await User.findOne({ email }).lean();
    if (existing) {
      return res.status(409).json({ error: 'An account with this email address already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      email,
      passwordHash,
      phone,
      role: 'customer',
      isActive: true,
    });

    const token = signAuthToken(user);
    return res.status(201).json({ token, user: formatUser(user) });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const email = safeText(req.body?.email, 140).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (!user.isActive) {
      return res.status(403).json({ error: 'Your account is currently deactivated. Contact support.' });
    }

    const passwordMatch = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatch) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signAuthToken(user);
    return res.json({ token, user: formatUser(user) });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, (req, res) => {
  return res.json({ user: formatUser(req.user) });
});

router.get('/profile', authenticate, async (req, res, next) => {
  try {
    const userId = req.user._id;
    let stats = {};

    if (req.user.role === 'customer') {
      const [totalShipments, activeShipments, savedAddresses] = await Promise.all([
        Shipment.countDocuments({ customerId: userId }),
        Shipment.countDocuments({
          customerId: userId,
          currentStatus: { $nin: ['Delivered', 'Cancelled'] },
        }),
        Address.countDocuments({ userId }),
      ]);
      stats = { totalShipments, activeShipments, savedAddresses };
    } else if (req.user.role === 'staff') {
      const [assignedShipments, activeQueue] = await Promise.all([
        ShipmentAssignment.countDocuments({ staffId: userId }),
        Shipment.countDocuments({
          currentStatus: { $nin: ['Delivered', 'Cancelled'] },
        }),
      ]);
      stats = { assignedShipments, activeQueue };
    } else {
      const [totalShipments, totalUsers] = await Promise.all([
        Shipment.countDocuments({}),
        User.countDocuments({}),
      ]);
      stats = { totalShipments, totalUsers };
    }

    return res.json({ user: formatUser(req.user), stats });
  } catch (err) {
    next(err);
  }
});

router.patch('/profile', authenticate, async (req, res, next) => {
  try {
    const name = safeText(req.body?.name, 100);
    const phone = safeText(req.body?.phone, 24);

    if (!name || name.length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    }
    if (!phone || phone.replace(/\D/g, '').length < 8) {
      return res.status(400).json({ error: 'Please enter a valid contact phone number.' });
    }

    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { name, phone } },
      { new: true }
    ).select('-passwordHash');

    if (!updated) {
      return res.status(404).json({ error: 'Account not found.' });
    }

    return res.json({ user: formatUser(updated) });
  } catch (err) {
    next(err);
  }
});

router.patch('/password', authenticate, async (req, res, next) => {
  try {
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current password and new password are required.' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters long.' });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ error: 'Account not found.' });
    }

    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    await user.save();

    return res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    next(err);
  }
});

export default router;
