/**
 * Authentication Routes
 */

import { Router } from 'express';
import { z } from 'zod';
import { validateBody, validateParams, asyncHandler } from '../middleware/index.js';
import { apiKeyAuth, requireTenant } from '../middleware/auth.js';
import { rateLimitAuth } from '../middleware/rateLimit.js';
import * as authService from '../services/auth.service.js';

const router = Router();

// Validation schemas
const exchangeTokenSchema = z.object({
  api_key: z.string().min(1),
});

const createTenantSchema = z.object({
  name: z.string().min(1).max(255),
  api_key: z.string().min(1).optional(),
});

/**
 * POST /auth/token
 * Exchange API key for JWT access token
 */
router.post(
  '/token',
  rateLimitAuth,
  validateBody(exchangeTokenSchema),
  asyncHandler(async (req, res) => {
    const { api_key } = req.body;

    const result = await authService.exchangeApiKeyForToken(api_key);

    res.json({
      access_token: result.accessToken,
      tenant_id: result.tenant.id,
      tenant_name: result.tenant.name,
    });
  })
);

/**
 * POST /auth/tenants
 * Create a new tenant (admin only, for now)
 */
router.post(
  '/tenants',
  validateBody(createTenantSchema),
  asyncHandler(async (req, res) => {
    const { name } = req.body;

    const tenant = await authService.createTenant({ name, api_key: '' });

    res.status(201).json({
      id: tenant.id,
      name: tenant.name,
      api_key: tenant.api_key,
      created_at: tenant.created_at,
    });
  })
);

/**
 * GET /auth/tenants
 * List all tenants (admin only)
 */
router.get(
  '/tenants',
  asyncHandler(async (req, res) => {
    const limit = parseInt(req.query.limit as string) || 50;
    const offset = parseInt(req.query.offset as string) || 0;

    const tenants = await authService.listTenants(limit, offset);

    res.json({
      tenants,
      pagination: {
        limit,
        offset,
        count: tenants.length,
      },
    });
  })
);

/**
 * GET /auth/tenants/:id
 * Get tenant by ID
 */
router.get(
  '/tenants/:id',
  asyncHandler(async (req, res) => {
    const tenant = await authService.getTenantById(req.params.id);

    res.json(tenant);
  })
);

/**
 * POST /auth/tenants/:id/regenerate-key
 * Regenerate API key for a tenant
 */
router.post(
  '/tenants/:id/regenerate-key',
  asyncHandler(async (req, res) => {
    const newApiKey = await authService.regenerateApiKey(req.params.id);

    res.json({
      api_key: newApiKey,
    });
  })
);

/**
 * DELETE /auth/tenants/:id
 * Delete a tenant
 */
router.delete(
  '/tenants/:id',
  asyncHandler(async (req, res) => {
    await authService.deleteTenant(req.params.id);

    res.status(204).end();
  })
);

export default router;
