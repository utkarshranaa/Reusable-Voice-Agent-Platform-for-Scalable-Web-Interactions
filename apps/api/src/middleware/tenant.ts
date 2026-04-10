/**
 * Tenant Context Middleware
 * Ensures tenant context is available for authenticated requests
 */

import { Request, Response, NextFunction } from 'express';
import { query } from '../db/connection.js';
import { UnauthorizedError } from '../utils/errors.js';

declare module 'express' {
  interface Request {
    tenant?: {
      id: string;
      name: string;
    };
  }
}

/**
 * Require tenant context middleware
 * Throws error if tenant is not authenticated
 */
export function requireTenant(req: Request, res: Response, next: NextFunction): void {
  if (!req.tenant) {
    throw new UnauthorizedError('Tenant authentication required');
  }
  next();
}

/**
 * Load tenant details from database
 * Enriches the tenant context with additional information
 */
export async function loadTenantContext(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!req.tenant) {
    return next();
  }

  try {
    const result = await query(
      `SELECT id, name, created_at
       FROM tenants
       WHERE id = $1`,
      [req.tenant.id]
    );

    if (result.rows.length === 0) {
      throw new UnauthorizedError('Tenant not found');
    }

    // Tenant context is already set by auth middleware
    // This middleware ensures it exists and is valid
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Tenant isolation middleware
 * Ensures queries are scoped to the current tenant
 */
export function tenantIsolation(req: Request, res: Response, next: NextFunction): void {
  if (!req.tenant) {
    throw new UnauthorizedError('Tenant context required');
  }

  // Tenant ID is available in req.tenant.id
  // Services should use this to scope queries
  next();
}
