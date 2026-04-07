/**
 * Authentication Middleware
 */

import { Request, Response, NextFunction } from 'express';
import { query } from '../db/connection.js';
import { extractToken, verifyAccessToken, verifyApiKey, type JwtPayload } from '../utils/auth.js';
import { UnauthorizedError, ForbiddenError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

declare module 'express' {
  interface Request {
    tenant?: TenantContext;
    user?: JwtPayload;
  }
}

export interface TenantContext {
  id: string;
  name: string;
}

/**
 * Authenticate using API key from X-API-Key header
 */
export async function apiKeyAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const apiKey = req.headers['x-api-key'] as string;

    if (!apiKey) {
      throw new UnauthorizedError('API key is required');
    }

    // Hash the provided API key and look it up
    const apiKeyHash = hashApiKey(apiKey);

    const result = await query<Tenant>(
      'SELECT id, name FROM tenants WHERE api_key_hash = $1',
      [apiKeyHash]
    );

    if (result.rows.length === 0) {
      logger.warn('Invalid API key attempt', { requestId: req.id });
      throw new UnauthorizedError('Invalid API key');
    }

    const tenant = result.rows[0];

    req.tenant = {
      id: tenant.id,
      name: tenant.name,
    };

    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Authenticate using JWT from Authorization header
 */
export function jwtAuth(req: Request, res: Response, next: NextFunction): void {
  try {
    const authHeader = req.headers.authorization;
    const token = extractToken(authHeader);

    if (!token) {
      throw new UnauthorizedError('Authorization token is required');
    }

    const payload = verifyAccessToken(token);

    // Verify tenant exists and is active
    // This could be cached in Redis for performance
    req.user = payload;

    // If this is a tenant token, load tenant context
    if (payload.type === 'tenant') {
      query('SELECT id, name FROM tenants WHERE id = $1', [payload.tenantId])
        .then((result) => {
          if (result.rows.length === 0) {
            throw new UnauthorizedError('Tenant not found');
          }
          req.tenant = {
            id: result.rows[0].id,
            name: result.rows[0].name,
          };
          next();
        })
        .catch((error) => next(error));
    } else {
      next();
    }
  } catch (error) {
    next(error);
  }
}

/**
 * Combined authentication - accepts either API key or JWT
 */
export function optionalAuth(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const apiKey = req.headers['x-api-key'] as string;
  const authHeader = req.headers.authorization;

  if (apiKey) {
    apiKeyAuth(req, res, next);
  } else if (authHeader) {
    jwtAuth(req, res, next);
  } else {
    // No auth provided, continue without context
    next();
  }
}

import { hashApiKey } from '../utils/auth.js';

interface Tenant {
  id: string;
  name: string;
}
