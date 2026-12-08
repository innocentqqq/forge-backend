import crypto from 'node:crypto';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env, isProduction } from './config/env';
import { loadModuleRouters } from './config/module-loader';
import { supabaseAdmin } from './config/supabase';
import { errorHandler, notFoundHandler } from './middleware/error';
import { createRateLimiter } from './middleware/rate-limit';

function corsOrigin(): string | string[] {
  if (env.CORS_ORIGIN === '*') {
    return '*';
  }
  return env.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function healthPayload(db?: 'ok' | 'degraded') {
  return {
    status: db === 'degraded' ? 'degraded' : 'ok',
    service: 'forge-api',
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    ...(db ? { database: db } : {}),
  };
}

async function handleHealth(req: express.Request, res: express.Response): Promise<void> {
  if (req.query.deep === '1' || req.query.deep === 'true') {
    try {
      const { error } = await supabaseAdmin
        .from('profiles')
        .select('id', { count: 'exact', head: true });
      if (error) {
        res.status(503).json(healthPayload('degraded'));
        return;
      }
      res.status(200).json(healthPayload('ok'));
      return;
    } catch {
      res.status(503).json(healthPayload('degraded'));
      return;
    }
  }
  res.status(200).json(healthPayload());
}

export function createApp(): express.Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: corsOrigin() }));
  app.use(express.json({ limit: '1mb' }));

  // Attach request ID and emit lightweight structured access logs outside tests.
  app.use((req, res, next) => {
    const incomingId = req.header('x-request-id');
    const requestId =
      typeof incomingId === 'string' && incomingId.trim() ? incomingId.trim() : crypto.randomUUID();
    res.setHeader('X-Request-Id', requestId);

    if (process.env.NODE_ENV !== 'test') {
      const startedAt = Date.now();
      res.on('finish', () => {
        console.log(
          JSON.stringify({
            level: 'info',
            requestId,
            method: req.method,
            path: req.originalUrl,
            status: res.statusCode,
            durationMs: Date.now() - startedAt,
          }),
        );
      });
    }
    next();
  });

  app.get('/health', (req, res) => {
    void handleHealth(req, res);
  });

  const api = express.Router();
  api.get('/health', (req, res) => {
    void handleHealth(req, res);
  });

  api.use(createRateLimiter({ windowMs: 60_000, max: 180, keyPrefix: 'api' }));
  api.use('/models', createRateLimiter({ windowMs: 60_000, max: 30, keyPrefix: 'models' }));
  api.use('/auth', createRateLimiter({ windowMs: 60_000, max: 30, keyPrefix: 'auth' }));

  for (const { basePath, router } of loadModuleRouters()) {
    api.use(basePath, router);
  }

  app.use('/api/v1', api);

  app.use(notFoundHandler);
  app.use(errorHandler);

  if (isProduction) {
    app.set('trust proxy', 1);
  }

  return app;
}

export const app = createApp();
