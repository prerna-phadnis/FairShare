import { existsSync } from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { isDatabaseConnected } from './config/db.js';
import { env } from './config/env.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { authRouter } from './routes/auth.routes.js';
import { groupRouter } from './routes/group.routes.js';

/** The React build, served by the API in production so the app runs as one service. */
const CLIENT_DIST = path.resolve(import.meta.dirname, '../../client/dist');

/** Build the Express app without listening, so tests can drive it with supertest. */
export function createApp() {
  const app = express();

  // One reverse proxy (e.g. Render) sits in front: use its X-Forwarded-For for req.ip and rate limits.
  app.set('trust proxy', 1);
  app.use(helmet());
  if (env.CLIENT_ORIGIN) {
    const origins = env.CLIENT_ORIGIN.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);
    app.use(cors({ origin: origins, credentials: true }));
  }
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  if (env.NODE_ENV === 'development') app.use(morgan('dev'));

  app.use('/api', apiLimiter);
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', db: isDatabaseConnected() ? 'up' : 'down' });
  });
  app.use('/api/auth', authRouter);
  app.use('/api/groups', groupRouter);
  app.use('/api', notFound);

  if (existsSync(path.join(CLIENT_DIST, 'index.html'))) {
    app.use(express.static(CLIENT_DIST));
    // Client-side routes such as /groups/123 load the SPA; /api paths were answered above.
    app.get('/{*splat}', (_req, res) => res.sendFile(path.join(CLIENT_DIST, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}
