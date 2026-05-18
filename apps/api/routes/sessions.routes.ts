/**
 * Session Routes
 */

import { Router } from 'express';
import { z } from 'zod';
import { validateBody, validateParams, validateQuery, asyncHandler } from '../middleware/index.js';
import { apiKeyAuth, requireTenant } from '../middleware/auth.js';
import { rateLimitApi } from '../middleware/rateLimit.js';
import * as sessionService from '../services/session.service.js';
import * as orchestrationService from '../services/orchestration.service.js';
import { NotFoundError } from '../utils/errors.js';

const router = Router();

// Validation schemas
const createSessionSchema = z.object({
  mode: z.enum(['voice', 'text']).default('voice'),
  metadata: z.record(z.any()).optional(),
});

const updateSessionSchema = z.object({
  resolved: z.boolean().optional(),
  escalated: z.boolean().optional(),
  metadata: z.record(z.any()).optional(),
});

const listSessionsSchema = z.object({
  limit: z.coerce.number().min(1).max(100).default(50),
  offset: z.coerce.number().min(0).default(0),
  mode: z.enum(['voice', 'text']).optional(),
  resolved: z.coerce.boolean().optional(),
});

/**
 * POST /sessions
 * Create a new session
 */
router.post(
  '/',
  apiKeyAuth,
  requireTenant,
  rateLimitApi,
  validateBody(createSessionSchema),
  asyncHandler(async (req, res) => {
    const tenantId = req.tenant!.id;

    const session = await sessionService.create({
      tenant_id: tenantId,
      mode: req.body.mode,
      metadata: req.body.metadata,
    });

    // Initialize voice agent for the session
    if (req.body.mode === 'voice') {
      await orchestrationService.initializeSession({
        tenantId,
        sessionId: session.id,
        persona: 'a helpful voice assistant',
        escalation: {
          confidenceThreshold: 0.4,
          destination: 'webhook',
        },
      });
    }

    res.status(201).json({
      id: session.id,
      token: session.token,
      mode: session.mode,
      started_at: session.started_at,
    });
  })
);

/**
 * GET /sessions
 * List sessions for the tenant
 */
router.get(
  '/',
  apiKeyAuth,
  requireTenant,
  validateQuery(listSessionsSchema),
  asyncHandler(async (req, res) => {
    const tenantId = req.tenant!.id;
    const { limit, offset, mode, resolved } = req.query as any;

    const result = await sessionService.listByTenant(tenantId, {
      limit,
      offset,
      mode,
      resolved,
    });

    res.json({
      sessions: result.sessions,
      pagination: {
        limit,
        offset,
        total: result.total,
        count: result.sessions.length,
      },
    });
  })
);

/**
 * GET /sessions/active
 * Get active sessions
 */
router.get(
  '/active',
  apiKeyAuth,
  requireTenant,
  asyncHandler(async (req, res) => {
    const tenantId = req.tenant!.id;
    const limit = parseInt(req.query.limit as string) || 10;

    const sessions = await sessionService.getActive(tenantId, limit);

    res.json({
      sessions,
      count: sessions.length,
    });
  })
);

/**
 * GET /sessions/:id
 * Get a specific session with messages
 */
router.get(
  '/:id',
  apiKeyAuth,
  requireTenant,
  validateParams(z.object({ id: z.string().uuid() })),
  asyncHandler(async (req, res) => {
    const session = await sessionService.getWithMessages(req.params.id);

    if (session.tenant_id !== req.tenant!.id) {
      throw new NotFoundError('Session', req.params.id);
    }

    res.json(session);
  })
);

/**
 * PUT /sessions/:id
 * Update a session
 */
router.put(
  '/:id',
  apiKeyAuth,
  requireTenant,
  validateParams(z.object({ id: z.string().uuid() })),
  validateBody(updateSessionSchema),
  asyncHandler(async (req, res) => {
    const session = await sessionService.getById(req.params.id);

    if (session.tenant_id !== req.tenant!.id) {
      throw new NotFoundError('Session', req.params.id);
    }

    const updated = await sessionService.update(req.params.id, req.body);

    res.json(updated);
  })
);

/**
 * POST /sessions/:id/end
 * End a session
 */
router.post(
  '/:id/end',
  apiKeyAuth,
  requireTenant,
  validateParams(z.object({ id: z.string().uuid() })),
  validateBody(z.object({
    resolved: z.boolean().default(false),
  })),
  asyncHandler(async (req, res) => {
    const session = await sessionService.getById(req.params.id);

    if (session.tenant_id !== req.tenant!.id) {
      throw new NotFoundError('Session', req.params.id);
    }

    await orchestrationService.endSession(req.params.id, req.body.resolved);
    const updated = await sessionService.getById(req.params.id);

    res.json(updated);
  })
);

/**
 * DELETE /sessions/:id
 * Delete a session
 */
router.delete(
  '/:id',
  apiKeyAuth,
  requireTenant,
  validateParams(z.object({ id: z.string().uuid() })),
  asyncHandler(async (req, res) => {
    const session = await sessionService.getById(req.params.id);

    if (session.tenant_id !== req.tenant!.id) {
      throw new NotFoundError('Session', req.params.id);
    }

    await sessionService.delete(req.params.id);

    res.status(204).end();
  })
);

/**
 * GET /sessions/:id/transcript
 * Get session transcript
 */
router.get(
  '/:id/transcript',
  apiKeyAuth,
  requireTenant,
  validateParams(z.object({ id: z.string().uuid() })),
  asyncHandler(async (req, res) => {
    const session = await sessionService.getById(req.params.id);

    if (session.tenant_id !== req.tenant!.id) {
      throw new NotFoundError('Session', req.params.id);
    }

    const sessionWithMessages = await sessionService.getWithMessages(req.params.id);

    res.json({
      transcript: sessionWithMessages.messages.map(m => ({
        role: m.role,
        content: m.content,
        timestamp: m.created_at,
      })),
    });
  })
);

export default router;
