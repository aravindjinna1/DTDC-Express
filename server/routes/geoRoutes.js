import express from 'express';
import rateLimit from 'express-rate-limit';
import { safeText } from '../middleware/auth.js';
import {
  ALLOWED_MAP_STYLES,
  autocompletePlaces,
  fetchTileBuffer,
  hasGeoapifyKey,
  resolveLiveRoute,
} from '../services/geoapifyService.js';
import { sanitizeCoordinates } from '../shared/logisticsIntelligence.js';

const router = express.Router();

const geoDataLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 90,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many location lookup requests. Please pause briefly.' },
});

const tileLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 450,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many map tile requests.' },
});

router.get('/status', (_req, res) => {
  res.json({
    configured: hasGeoapifyKey(),
    styles: Array.from(ALLOWED_MAP_STYLES),
  });
});

router.get('/autocomplete', geoDataLimiter, async (req, res, next) => {
  try {
    const text = safeText(req.query.text, 120);
    const country = safeText(req.query.country, 60);
    const type = req.query.type === 'address' ? 'address' : 'city';
    const limit = Number(req.query.limit) || 6;

    const result = await autocompletePlaces({ text, country, type, limit });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/route', geoDataLimiter, async (req, res, next) => {
  try {
    const originRaw = req.body?.origin || {};
    const destRaw = req.body?.destination || {};
    const serviceType = safeText(req.body?.serviceType, 40) || 'Express';

    const origin = {
      city: safeText(originRaw.city, 80),
      state: safeText(originRaw.state, 80),
      country: safeText(originRaw.country, 60) || 'India',
      postalCode: safeText(originRaw.postalCode, 16),
      coordinates: sanitizeCoordinates(originRaw.coordinates),
    };
    const destination = {
      city: safeText(destRaw.city, 80),
      state: safeText(destRaw.state, 80),
      country: safeText(destRaw.country, 60) || 'India',
      postalCode: safeText(destRaw.postalCode, 16),
      coordinates: sanitizeCoordinates(destRaw.coordinates),
    };

    if (!origin.city && !destination.city) {
      return res.status(400).json({ error: 'Origin and destination cities are required.' });
    }

    const route = await resolveLiveRoute({ origin, destination, serviceType });
    res.json({ route });
  } catch (err) {
    next(err);
  }
});

router.get('/tiles/:style/:z/:x/:tile', tileLimiter, async (req, res, next) => {
  try {
    const style = safeText(req.params.style, 32);
    const match = /^(\d+)(@2x)?\.png$/.exec(String(req.params.tile || ''));
    if (!match) {
      return res.status(400).json({ error: 'Invalid tile filename.' });
    }
    const result = await fetchTileBuffer({
      style,
      z: req.params.z,
      x: req.params.x,
      y: match[1],
      retina: Boolean(match[2]),
    });
    if (result.status !== 200) {
      return res.status(result.status).json({ error: result.error || 'Tile unavailable.' });
    }
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    res.send(result.buffer);
  } catch (err) {
    next(err);
  }
});

export default router;
