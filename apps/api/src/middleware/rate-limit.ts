import type { NextFunction, Request, Response } from 'express';
import { AppError } from './error';

export interface RateLimitOptions {
  windowMs: number;
  max: number;
  keyPrefix?: string;
  /** Disabled in Jest by default unless explicitly enabled by a unit test. */
  enabledInTest?: boolean;
}

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Lightweight sliding-window rate limiter with bounded memory cleanup.
 * Uses authenticated user id when available, falling back to client IP.
 */
export function createRateLimiter(options: RateLimitOptions) {
  const { windowMs, max, keyPrefix = 'global', enabledInTest = false } = options;
  const buckets = new Map<string, Bucket>();
  let lastPrune = Date.now();

  return function rateLimitMiddleware(req: Request, res: Response, next: NextFunction): void {
    if (process.env.NODE_ENV === 'test' && !enabledInTest) {
      next();
      return;
    }

    const now = Date.now();
    if (now - lastPrune > windowMs) {
      for (const [key, bucket] of buckets) {
        if (bucket.resetAt <= now) buckets.delete(key);
      }
      lastPrune = now;
    }

    const identity = req.user?.id ?? req.ip ?? req.socket.remoteAddress ?? 'unknown';
    const key = `${keyPrefix}:${identity}`;
    const existing = buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      res.setHeader('X-RateLimit-Limit', String(max));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - 1)));
      next();
      return;
    }

    existing.count += 1;
    const remaining = Math.max(0, max - existing.count);
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    if (existing.count > max) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      next(new AppError(429, 'RATE_LIMITED', 'Too many requests. Please try again shortly.'));
      return;
    }

    next();
  };
}
