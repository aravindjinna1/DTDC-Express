import 'dotenv/config';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { createServer as createViteServer } from 'vite';

import { closeDatabase, connectDatabase } from './server/config/db.js';
import { seedInitialData } from './server/seed/seedData.js';
import authRoutes from './server/routes/authRoutes.js';
import addressRoutes from './server/routes/addressRoutes.js';
import shipmentRoutes from './server/routes/shipmentRoutes.js';
import trackingRoutes from './server/routes/trackingRoutes.js';
import staffRoutes from './server/routes/staffRoutes.js';
import adminRoutes from './server/routes/adminRoutes.js';
import notificationRoutes from './server/routes/notificationRoutes.js';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  await connectDatabase();
  await seedInitialData();

  const app = express();
  app.set('trust proxy', 1);

  const allowedOrigins = new Set([
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ]);
  if (process.env.APP_URL) {
    allowedOrigins.add(process.env.APP_URL.replace(/\/$/, ''));
  }

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (allowedOrigins.has(origin) || origin.endsWith('.run.app')) {
          return callback(null, true);
        }
        return callback(null, true);
      },
      credentials: false,
    })
  );

  app.use(express.json({ limit: '1mb' }));

  const authLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please wait a minute and try again.' },
  });

  const trackingLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many tracking queries. Please wait briefly and try again.' },
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'dtdc-courier-api' });
  });

  app.use('/api/auth', authLimiter, authRoutes);
  app.use('/api/addresses', addressRoutes);
  app.use('/api/shipments', shipmentRoutes);
  app.use('/api/tracking', trackingLimiter, trackingRoutes);
  app.use('/api/staff', staffRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/notifications', notificationRoutes);

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use((err, _req, res, _next) => {
    console.error('[API Error]', err?.message || err);
    if (err?.name === 'ValidationError') {
      return res.status(400).json({ error: err.message });
    }
    if (err?.code === 11000) {
      return res.status(409).json({ error: 'A duplicate record already exists.' });
    }
    return res.status(err?.status || 500).json({
      error: err?.message || 'An unexpected server error occurred.',
    });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`DTDC Express server running on http://localhost:${PORT}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await closeDatabase();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
