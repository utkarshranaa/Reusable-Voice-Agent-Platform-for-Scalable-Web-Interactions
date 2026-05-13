/**
 * Session Service
 * Manages conversation sessions
 */

import { randomUUID } from 'crypto';
import { query, transaction } from '../db/connection.js';
import { generateSessionToken } from '../utils/auth.js';
import { NotFoundError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import type { CreateSessionInput, Session, UpdateSessionInput } from '../models/session.model.js';

export class SessionService {
  /**
   * Create a new session
   */
  async create(input: CreateSessionInput): Promise<Session & { token: string }> {
    const sessionId = randomUUID();

    const result = await query(
      `INSERT INTO sessions (id, tenant_id, mode, metadata)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [sessionId, input.tenant_id, input.mode, input.metadata || {}]
    );

    const session = result.rows[0];

    // Generate session token for WebSocket
    const token = generateSessionToken(input.tenant_id, sessionId);

    logger.info('Session created', {
      sessionId,
      tenantId: input.tenant_id,
      mode: input.mode,
    });

    return {
      ...session,
      token,
    };
  }

  /**
   * Get session by ID
   */
  async getById(sessionId: string): Promise<Session> {
    const result = await query(
      `SELECT * FROM sessions WHERE id = $1`,
      [sessionId]
    );

    if (result.rows.length === 0) {
      throw new NotFoundError('Session', sessionId);
    }

    return result.rows[0];
  }

  /**
   * Get session with messages
   */
  async getWithMessages(sessionId: string): Promise<Session & { messages: any[] }> {
    const session = await this.getById(sessionId);

    const messagesResult = await query(
      `SELECT * FROM messages WHERE session_id = $1 ORDER BY created_at ASC`,
      [sessionId]
    );

    return {
      ...session,
      messages: messagesResult.rows,
    };
  }

  /**
   * List sessions for a tenant
   */
  async listByTenant(
    tenantId: string,
    options: {
      limit?: number;
      offset?: number;
      mode?: 'voice' | 'text';
      resolved?: boolean;
    } = {}
  ): Promise<{ sessions: Session[]; total: number }> {
    const { limit = 50, offset = 0, mode, resolved } = options;

    let whereClause = 'WHERE tenant_id = $1';
    const params: any[] = [tenantId];
    let paramIndex = 2;

    if (mode) {
      whereClause += ` AND mode = $${paramIndex++}`;
      params.push(mode);
    }

    if (resolved !== undefined) {
      whereClause += ` AND resolved = $${paramIndex++}`;
      params.push(resolved);
    }

    // Get total count
    const countResult = await query(
      `SELECT COUNT(*) FROM sessions ${whereClause}`,
      params
    );
    const total = parseInt(countResult.rows[0].count);

    // Get sessions
    const sessionsResult = await query(
      `SELECT * FROM sessions ${whereClause} ORDER BY started_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex++}`,
      [...params, limit, offset]
    );

    return {
      sessions: sessionsResult.rows,
      total,
    };
  }

  /**
   * Update session
   */
  async update(sessionId: string, updates: UpdateSessionInput): Promise<Session> {
    const fields: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (updates.ended_at !== undefined) {
      fields.push(`ended_at = $${paramIndex++}`);
      values.push(updates.ended_at);
    }

    if (updates.resolved !== undefined) {
      fields.push(`resolved = $${paramIndex++}`);
      values.push(updates.resolved);
    }

    if (updates.escalated !== undefined) {
      fields.push(`escalated = $${paramIndex++}`);
      values.push(updates.escalated);
    }

    if (updates.metadata !== undefined) {
      fields.push(`metadata = $${paramIndex++}`);
      values.push(updates.metadata);
    }

    if (fields.length === 0) {
      return this.getById(sessionId);
    }

    values.push(sessionId);

    const result = await query(
      `UPDATE sessions SET ${fields.join(', ')} WHERE id = $${paramIndex} RETURNING *`,
      values
    );

    if (result.rows.length === 0) {
      throw new NotFoundError('Session', sessionId);
    }

    logger.info('Session updated', { sessionId, updates });

    return result.rows[0];
  }

  /**
   * End a session
   */
  async end(sessionId: string, resolved: boolean = false): Promise<Session> {
    return this.update(sessionId, {
      ended_at: new Date(),
      resolved,
    });
  }

  /**
   * Mark session as escalated
   */
  async markEscalated(sessionId: string): Promise<Session> {
    return this.update(sessionId, {
      escalated: true,
    });
  }

  /**
   * Get session statistics for a tenant
   */
  async getStats(tenantId: string): Promise<{
    total: number;
    active: number;
    resolved: number;
    escalated: number;
    voice: number;
    text: number;
    resolutionRate: number;
    escalationRate: number;
  }> {
    const result = await query(
      `SELECT
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE ended_at IS NULL) as active,
        COUNT(*) FILTER (WHERE resolved = true) as resolved,
        COUNT(*) FILTER (WHERE escalated = true) as escalated,
        COUNT(*) FILTER (WHERE mode = 'voice') as voice,
        COUNT(*) FILTER (WHERE mode = 'text') as text
       FROM sessions
       WHERE tenant_id = $1`,
      [tenantId]
    );

    const stats = result.rows[0];

    const total = parseInt(stats.total) || 0;
    const resolved = parseInt(stats.resolved) || 0;
    const escalated = parseInt(stats.escalated) || 0;

    return {
      total,
      active: parseInt(stats.active) || 0,
      resolved,
      escalated,
      voice: parseInt(stats.voice) || 0,
      text: parseInt(stats.text) || 0,
      resolutionRate: total > 0 ? resolved / total : 0,
      escalationRate: total > 0 ? escalated / total : 0,
    };
  }

  /**
   * Delete a session
   */
  async delete(sessionId: string): Promise<void> {
    await query('DELETE FROM sessions WHERE id = $1', [sessionId]);

    logger.info('Session deleted', { sessionId });
  }

  /**
   * Get recent active sessions
   */
  async getActive(tenantId: string, limit = 10): Promise<Session[]> {
    const result = await query(
      `SELECT * FROM sessions
       WHERE tenant_id = $1 AND ended_at IS NULL
       ORDER BY started_at DESC
       LIMIT $2`,
      [tenantId, limit]
    );

    return result.rows;
  }

  /**
   * Check if session exists and is active
   */
  async isActive(sessionId: string): Promise<boolean> {
    const result = await query(
      `SELECT 1 FROM sessions WHERE id = $1 AND ended_at IS NULL`,
      [sessionId]
    );

    return result.rows.length > 0;
  }
}

// Export singleton instance
export const sessionService = new SessionService();
