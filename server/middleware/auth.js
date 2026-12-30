import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/index.js';

const runtimeJwtFallback = crypto.randomBytes(32).toString('hex');

function getJwtSecret() {
  return env.JWT_SECRET || runtimeJwtFallback;
}

export function signAuthToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      role: user.role,
      email: user.email,
    },
    getJwtSecret(),
    { expiresIn: '24h' }
  );
}

export function safeText(val, maxLen = 200) {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

export async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }
    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({ error: 'Authentication token missing.' });
    }

    const decoded = jwt.verify(token, getJwtSecret());
    const user = await User.findById(decoded.sub).select('-passwordHash').lean();
    if (!user) {
      return res.status(401).json({ error: 'Account no longer exists.' });
    }
    if (!user.isActive) {
      return res.status(403).json({ error: 'This account has been deactivated by an administrator.' });
    }

    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
}

export async function optionalAuthenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return next();
    }
    const token = authHeader.slice(7).trim();
    if (!token) return next();

    const decoded = jwt.verify(token, getJwtSecret());
    const user = await User.findById(decoded.sub).select('-passwordHash').lean();
    if (user && user.isActive) {
      req.user = user;
    }
  } catch {
    // Public endpoint continues without authenticated context
  }
  next();
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission to perform this action.' });
    }
    next();
  };
}
