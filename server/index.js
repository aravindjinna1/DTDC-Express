import './config/env.js';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';

import { CLIENT_DIR, DIST_DIR, env } from './config/env.js';
import { closeDatabase, connectDatabase } from './config/db.js';
import { seedInitialData } from './seed/seedData.js';
import authRoutes from './routes/authRoutes.js';
import addressRoutes from './routes/addressRoutes.js';
import shipmentRoutes from './routes/shipmentRoutes.js';
import trackingRoutes from './routes/trackingRoutes.js';
import staffRoutes from './routes/staffRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import mcpRoutes from './routes/mcpRoutes.js';
import realtimeRoutes from './routes/realtimeRoutes.js';
import featureRoutes from './routes/featureRoutes.js';
import geoRoutes from './routes/geoRoutes.js';

async function startServer() {
  await connectDatabase();
  await seedInitialData();

  const app = express();
  app.set('trust proxy', 1);

  const allowedOrigins = new Set([
    `http://localhost:${env.PORT}`,
    `http://127.0.0.1:${env.PORT}`,
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ]);
  if (env.APP_URL) {
    allowedOrigins.add(env.APP_URL);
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
    res.json({ status: 'ok', service: 'dtdc-courier-api', architecture: 'client-server-mcp' });
  });

  app.use('/api/auth', authLimiter, authRoutes);
  app.use('/api/addresses', addressRoutes);
  app.use('/api/shipments', shipmentRoutes);
  app.use('/api/tracking', trackingLimiter, trackingRoutes);
  app.use('/api/staff', staffRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/mcp', trackingLimiter, mcpRoutes);
  app.use('/api/realtime', realtimeRoutes);
  app.use('/api/features', featureRoutes);
  app.use('/api/geo', geoRoutes);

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

  const docsDir = path.resolve(CLIENT_DIR, 'public/docs');
  app.use(
    '/docs',
    express.static(docsDir, {
      setHeaders(res, filePath) {
        if (filePath.endsWith('.pdf')) {
          res.setHeader('Content-Type', 'application/pdf');
          res.setHeader('Content-Disposition', `attachment; filename="${path.basename(filePath)}"`);
        } else if (filePath.endsWith('.md')) {
          res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
          res.setHeader('Content-Disposition', `attachment; filename="${path.basename(filePath)}"`);
        }
      },
    })
  );

  const embedVite = process.env.EMBED_VITE === 'true' && !env.IS_PROD;
  const distIndexPath = path.join(DIST_DIR, 'index.html');

  if (embedVite) {
    const clientViteEntry = path.resolve(CLIENT_DIR, 'node_modules/vite/dist/node/index.js');
    const viteModule = fs.existsSync(clientViteEntry)
      ? await import(pathToFileURL(clientViteEntry).href)
      : await import('vite');
    const vite = await viteModule.createServer({
      configFile: path.resolve(CLIENT_DIR, 'vite.config.js'),
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distIndexPath)) {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req, res) => {
      res.sendFile(distIndexPath);
    });
  } else {
    app.get('/', (_req, res) => {
      res.json({
        status: 'ok',
        service: 'dtdc-courier-api',
        message: 'API server is running. Start the frontend from the client/ folder.',
      });
    });
  }

  const server = app.listen(env.PORT, '0.0.0.0', () => {
    console.log(`DTDC Express server running on http://localhost:${env.PORT}`);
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
