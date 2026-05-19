/**
 * Analytics Routes
 */

import { Router } from 'express';
import { z } from 'zod';
import { validateQuery, asyncHandler } from '../middleware/index.js';
import { apiKeyAuth, requireTenant } from '../middleware/auth.js';
import { sessionService } from '../services/session.service.js';
import { escalationService } from '../services/escalation.service.js';
import { query } from '../db/connection.js';

const router = Router();

const dateRangeSchema = z.object({
  start: z.coerce.date().optional(),
  end: z.coerce.date().optional(),
});

/**
 * GET /analytics/summary
 * Get overall analytics summary
 */
router.get(
  '/summary',
  apiKeyAuth,
  requireTenant,
  asyncHandler(async (req, res) => {
    const tenantId = req.tenant!.id;
    const stats = await sessionService.getStats(tenantId);

    res.json({
      total_sessions: stats.total,
      active_sessions: stats.active,
      resolved_sessions: stats.resolved,
      escalated_sessions: stats.escalated,
      voice_sessions: stats.voice,
      text_sessions: stats.text,
      resolution_rate: stats.resolutionRate,
      escalation_rate: stats.escalationRate,
    });
  })
);

/**
 * GET /analytics/intents
 * Get top intents by frequency
 */
router.get(
  '/intents',
  apiKeyAuth,
  requireTenant,
  validateQuery(z.object({
    limit: z.coerce.number().min(1).max(100).default(10),
    days: z.coerce.number().min(1).max(365).default(30),
  })),
  asyncHandler(async (req, res) => {
    const tenantId = req.tenant!.id;
    const { limit, days } = req.query as any;

    const result = await query(
      `SELECT
        intent,
        COUNT(*) as count,
        AVG(confidence) as avg_confidence
       FROM messages m
       JOIN sessions s ON m.session_id = s.id
       WHERE s.tenant_id = $1
       AND m.intent IS NOT NULL
       AND m.created_at > NOW() - INTERVAL '${days} days'
       GROUP BY intent
       ORDER BY count DESC
       LIMIT $2`,
      [tenantId, limit]
    );

    res.json({
      intents: result.rows,
      count: result.rows.length,
    });
  })
);

/**
 * GET /analytics/timeseries
 * Get time-series data for sessions
 */
router.get(
  '/timeseries',
  apiKeyAuth,
  requireTenant,
  validateQuery(z.object({
    granularity: z.enum(['hour', 'day', 'week']).default('day'),
    days: z.coerce.number().min(1).max(365).default(30),
  })),
  asyncHandler(async (req, res) => {
    const tenantId = req.tenant!.id;
    const { granularity, days } = req.query as any;

    let interval = 'day';
    switch (granularity) {
      case 'hour':
        interval = 'hour';
        break;
      case 'week':
        interval = 'week';
        break;
    }

    const result = await query(
      `SELECT
        date_trunc($1, started_at) as period,
        COUNT(*) as total_sessions,
        COUNT(*) FILTER (WHERE resolved = true) as resolved_sessions,
        COUNT(*) FILTER (WHERE escalated = true) as escalated_sessions,
        COUNT(*) FILTER (WHERE mode = 'voice') as voice_sessions,
        COUNT(*) FILTER (WHERE mode = 'text') as text_sessions
       FROM sessions
       WHERE tenant_id = $2
       AND started_at > NOW() - INTERVAL '${days} days'
       GROUP BY period
       ORDER BY period DESC`,
      [interval, tenantId]
    );

    res.json({
      timeseries: result.rows,
      granularity,
    });
  })
);

/**
 * GET /analytics/escalations
 * Get escalation statistics
 */
router.get(
  '/escalations',
  apiKeyAuth,
  requireTenant,
  validateQuery(z.object({
    days: z.coerce.number().min(1).max(365).default(30),
  })),
  asyncHandler(async (req, res) => {
    const tenantId = req.tenant!.id;
    const { days } = req.query as any;

    const stats = await escalationService.getStats(tenantId, days);

    res.json(stats);
  })
);

/**
 * GET /analytics/volume
 * Get message and session volume metrics
 */
router.get(
  '/volume',
  apiKeyAuth,
  requireTenant,
  validateQuery(z.object({
    days: z.coerce.number().min(1).max(365).default(7),
  })),
  asyncHandler(async (req, res) => {
    const tenantId = req.tenant!.id;
    const { days } = req.query as any;

    const result = await query(
      `SELECT
        DATE(s.started_at) as date,
        COUNT(DISTINCT s.id) as sessions,
        COUNT(m.id) as messages,
        COUNT(DISTINCT s.id) FILTER (WHERE s.mode = 'voice') as voice_sessions,
        COUNT(DISTINCT s.id) FILTER (WHERE s.mode = 'text') as text_sessions,
        AVG(CASE WHEN s.ended_at IS NOT NULL THEN EXTRACT(EPOCH FROM (s.ended_at - s.started_at))/60 END) as avg_duration_minutes
       FROM sessions s
       LEFT JOIN messages m ON s.id = m.session_id
       WHERE s.tenant_id = $1
       AND s.started_at > NOW() - INTERVAL '${days} days'
       GROUP BY DATE(s.started_at)
       ORDER BY date DESC`,
      [tenantId]
    );

    res.json({
      volume: result.rows,
    });
  })
);

/**
 * GET /analytics/performance
 * Get performance metrics
 */
router.get(
  '/performance',
  apiKeyAuth,
  requireTenant,
  asyncHandler(async (req, res) => {
    const tenantId = req.tenant!.id;

    // Calculate average session duration
    const durationResult = await query(
      `SELECT
        AVG(EXTRACT(EPOCH FROM (ended_at - started_at))/60) as avg_duration_minutes,
        MIN(EXTRACT(EPOCH FROM (ended_at - started_at))/60) as min_duration_minutes,
        MAX(EXTRACT(EPOCH FROM (ended_at - started_at))/60) as max_duration_minutes
       FROM sessions
       WHERE tenant_id = $1
       AND ended_at IS NOT NULL`,
      [tenantId]
    );

    // Calculate messages per session
    const messagesResult = await query(
      `SELECT
        AVG(message_count) as avg_messages_per_session,
        MAX(message_count) as max_messages_per_session
       FROM (
         SELECT COUNT(*) as message_count
         FROM messages m
         JOIN sessions s ON m.session_id = s.id
         WHERE s.tenant_id = $1
         GROUP BY s.id
       ) counts`,
      [tenantId]
    );

    // Calculate resolution rate
    const resolutionResult = await query(
      `SELECT
        COUNT(*) FILTER (WHERE resolved = true) as resolved,
        COUNT(*) as total,
        CASE WHEN COUNT(*) > 0 THEN COUNT(*) FILTER (WHERE resolved = true)::float / COUNT(*) ELSE 0 END as resolution_rate
       FROM sessions
       WHERE tenant_id = $1`,
      [tenantId]
    );

    res.json({
      duration: durationResult.rows[0],
      messages_per_session: messagesResult.rows[0],
      resolution: resolutionResult.rows[0],
    });
  })
);

export default router;
