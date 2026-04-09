/**
 * Rate Limiting Middleware
 * Uses Redis for distributed rate limiting
 */

import { Request, Response, NextFunction } from 'express';
import { incrExpire, getJSON, setJSON } from '../db/redis.js';
import { RateLimitError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
  skipSuccessfulRequests?: boolean;
  skipFailedRequests?: boolean;
}

interface RateLimitInfo {
  count: number;
  resetTime: Date;
}

const DEFAULT_CONFIGS: Record<string, RateLimitConfig> = {
  api: {
    windowMs: 60000, // 1 minute
    maxRequests: 100,
    keyPrefix: 'ratelimit:api',
  },
  auth: {
    windowMs: 900000, // 15 minutes
    maxRequests: 5,
    keyPrefix: 'ratelimit:auth',
  },
  upload: {
    windowMs: 3600000, // 1 hour
    maxRequests: 50,
    keyPrefix: 'ratelimit:upload',
  },
  websocket: {
    windowMs: 60000, // 1 minute
    maxRequests: 60,
    keyPrefix: 'ratelimit:ws',
  },
};

/**
 * Create a rate limiter middleware
 */
export function createRateLimiter(config: RateLimitConfig) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // Get identifier - use tenant ID or IP
      const identifier = req.tenant?.id || req.ip || 'unknown';
      const key = `${config.keyPrefix}:${identifier}`;

      // Increment counter
      const count = await incrExpire(key, Math.ceil(config.windowMs / 1000));

      // Check if limit exceeded
      if (count > config.maxRequests) {
        const info: RateLimitInfo = {
          count,
          resetTime: new Date(Date.now() + config.windowMs),
        };

        // Set rate limit headers
        res.setHeader('X-RateLimit-Limit', config.maxRequests);
        res.setHeader('X-RateLimit-Remaining', 0);
        res.setHeader('X-RateLimit-Reset', info.resetTime.toISOString());

        logger.warn('Rate limit exceeded', {
          requestId: req.id,
          identifier,
          count,
          limit: config.maxRequests,
        });

        throw new RateLimitError('Rate limit exceeded');
      }

      // Calculate remaining requests
      const remaining = config.maxRequests - count;

      // Set rate limit headers
      res.setHeader('X-RateLimit-Limit', config.maxRequests);
      res.setHeader('X-RateLimit-Remaining', remaining);
      res.setHeader('X-RateLimit-Reset', new Date(Date.now() + config.windowMs).toISOString());

      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Pre-configured rate limiters
 */
export const rateLimitApi = createRateLimiter(DEFAULT_CONFIGS.api);
export const rateLimitAuth = createRateLimiter(DEFAULT_CONFIGS.auth);
export const rateLimitUpload = createRateLimiter(DEFAULT_CONFIGS.upload);
export const rateLimitWebSocket = createRateLimiter(DEFAULT_CONFIGS.websocket);

/**
 * Custom rate limiter factory
 */
export function rateLimit(options: Partial<RateLimitConfig> & { name: string }) {
  const config: RateLimitConfig = {
    windowMs: options.windowMs ?? 60000,
    maxRequests: options.maxRequests ?? 100,
    keyPrefix: options.keyPrefix ?? `ratelimit:${options.name}`,
    skipSuccessfulRequests: options.skipSuccessfulRequests ?? false,
    skipFailedRequests: options.skipFailedRequests ?? false,
  };

  return createRateLimiter(config);
}

/**
 * Per-tenant rate limiter
 * Limits requests per tenant rather than per IP
 */
export function rateLimitPerTenant(config: Partial<RateLimitConfig> = {}) {
  const limiter = createRateLimiter({
    windowMs: config.windowMs ?? 60000,
    maxRequests: config.maxRequests ?? 1000,
    keyPrefix: config.keyPrefix ?? 'ratelimit:tenant',
  });

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.tenant) {
      // No tenant context, skip rate limiting
      return next();
    }
    return limiter(req, res, next);
  };
}

/**
 * Session-based rate limiter
 * Limits requests per session
 */
export function rateLimitPerSession(config: Partial<RateLimitConfig> = {}) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const sessionId = req.params.sessionId || req.query.sessionId || req.body.sessionId;

    if (!sessionId) {
      // No session ID, skip rate limiting
      return next();
    }

    const limiter = createRateLimiter({
      windowMs: config.windowMs ?? 60000,
      maxRequests: config.maxRequests ?? 60,
      keyPrefix: config.keyPrefix ?? 'ratelimit:session',
    });

    // Override the key to use session ID
    const originalId = req.tenant?.id;
    req.tenant = { id: sessionId, name: 'session' } as any;

    try {
      await limiter(req, res, next);
    } finally {
      // Restore original tenant context
      if (originalId) {
        req.tenant = { id: originalId, name: 'tenant' } as any;
      }
    }
  };
}
