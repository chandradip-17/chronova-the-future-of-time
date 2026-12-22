import express, { type NextFunction, type Request, type Response } from 'express';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { publicError, runAssistant } from './assistant.js';
import { AssistantRequest } from './schema.js';

const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data:", "font-src 'self' data:",
  "worker-src 'self' blob:", "connect-src 'self' https://api.open-meteo.com https://geocoding-api.open-meteo.com",
  "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join('; ');

export interface AppOptions {
  aiEnabled: boolean;
  run?: typeof runAssistant;
  /** Requests allowed per address in each ten-minute window. */
  limit?: number;
  dist?: string;
  trustProxy?: boolean;
}

/** Fixed-window limiter. In memory, so use a shared store when running several instances. */
function rateLimit(limit: number, windowMs = 600_000) {
  const hits = new Map<string, { count: number; reset: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (hits.size > 5000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
    const key = req.ip ?? 'unknown';
    const entry = hits.get(key);
    const current = entry && entry.reset > now ? entry : { count: 0, reset: now + windowMs };
    current.count++;
    hits.set(key, current);
    if (current.count <= limit) return next();
    res.setHeader('Retry-After', Math.ceil((current.reset - now) / 1000));
    res.status(429).json({ error: 'You have asked a lot in a short time. Try again in a few minutes.' });
  };
}

export function createApp({ aiEnabled, run = runAssistant, limit = 30, dist = resolve('dist'), trustProxy = false }: AppOptions) {
  const app = express();
  app.disable('x-powered-by');
  if (trustProxy) app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.setHeader('Content-Security-Policy', CSP);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), screen-wake-lock=(self), fullscreen=(self)');
    next();
  });

  app.get('/api/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ai: aiEnabled });
  });

  app.post('/api/assistant', rateLimit(limit), express.json({ limit: '64kb' }), async (req, res) => {
    const origin = req.get('origin');
    if (origin && URL.parse(origin)?.host !== req.get('host')) return void res.status(403).json({ error: 'Cross-site requests are not allowed.' });
    if (!aiEnabled) return void res.status(503).json({ error: 'Claude is not configured on this server.' });
    const parsed = AssistantRequest.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'The request was not valid.' });

    const controller = new AbortController();
    res.on('close', () => controller.abort());
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
    const send = (data: unknown) => {
      if (!res.writableEnded) res.write(`data: ${JSON.stringify(data)}\n\n`);
    };
    try {
      await run(parsed.data, send, controller.signal);
      send({ type: 'done' });
    } catch (err) {
      if (!controller.signal.aborted) {
        console.error('assistant failed:', err instanceof Error ? `${err.name}: ${err.message}` : err);
        send({ type: 'error', message: publicError(err) });
      }
    }
    res.end();
  });

  app.use('/api', (_req, res) => void res.status(404).json({ error: 'Not found' }));

  if (existsSync(dist)) {
    app.use(express.static(dist, {
      setHeaders: (res, path) => res.setHeader('Cache-Control', /[\\/]assets[\\/]/.test(path) ? 'public, max-age=31536000, immutable' : 'no-cache'),
    }));
  }
  app.use((err: Error & { status?: number }, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(err);
    res.status(err.status ?? 500).json({ error: err.status === 413 ? 'The request is too large.' : 'The request could not be processed.' });
  });
  return app;
}
