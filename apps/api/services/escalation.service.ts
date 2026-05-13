/**
 * Escalation Service
 * Handles escalation logic and dispatch
 */

import { randomUUID } from 'crypto';
import { query } from '../db/connection.js';
import { llmService } from './llm.service.js';
import { logger } from '../utils/logger.js';
import type { EscalationTrigger, EscalationDestination } from '../models/escalation.model.js';

export interface EscalationConfig {
  confidenceThreshold: number;
  destination: EscalationDestination;
  webhookUrl?: string;
  emailTo?: string;
}

export interface EscalationContext {
  sessionId: string;
  tenantId: string;
  trigger: EscalationTrigger;
  reason: string;
  conversationSummary?: string;
  lastMessages?: string[];
}

export class EscalationService {
  /**
   * Check if escalation should be triggered
   */
  shouldEscalate(
    confidence: number,
    config: EscalationConfig
  ): boolean {
    return confidence < config.confidenceThreshold;
  }

  /**
   * Check for frustration signals in conversation
   */
  async detectFrustration(messages: Array<{ role: string; content: string }>): Promise<{
    frustrated: boolean;
    confidence: number;
    reason: string;
  }> {
    if (messages.length < 2) {
      return { frustrated: false, confidence: 0, reason: '' };
    }

    // Get recent user messages
    const userMessages = messages
      .filter(m => m.role === 'user')
      .slice(-3)
      .map(m => m.content);

    const conversation = userMessages.join('\n');

    try {
      const prompt = `Analyze this conversation for signs of user frustration or anger. Respond with JSON: {"frustrated": true/false, "confidence": 0-1, "reason": "brief explanation"}

Conversation:
"${conversation}"`;

      const response = await llmService.generate([
        { role: 'system', content: 'You are a helpful assistant that analyzes customer sentiment.' },
        { role: 'user', content: prompt },
      ]);

      const result = JSON.parse(response.content);
      return {
        frustrated: result.frustrated || false,
        confidence: result.confidence || 0,
        reason: result.reason || '',
      };
    } catch (error) {
      logger.error('Frustration detection failed', { error });
      return { frustrated: false, confidence: 0, reason: '' };
    }
  }

  /**
   * Trigger escalation
   */
  async trigger(context: EscalationContext, config: EscalationConfig): Promise<string> {
    const escalationId = randomUUID();

    const payload = {
      escalation_id: escalationId,
      session_id: context.sessionId,
      tenant_id: context.tenantId,
      trigger: context.trigger,
      reason: context.reason,
      conversation_summary: context.conversationSummary,
      last_messages: context.lastMessages,
      timestamp: new Date().toISOString(),
    };

    try {
      // Log escalation event
      await query(
        `INSERT INTO escalation_events (session_id, trigger, destination, payload_sent)
         VALUES ($1, $2, $3, $4)`,
        [context.sessionId, context.trigger, config.destination, JSON.stringify(payload)]
      );

      // Dispatch based on destination
      switch (config.destination) {
        case 'webhook':
          await this.dispatchWebhook(config.webhookUrl!, payload);
          break;

        case 'email':
          await this.dispatchEmail(config.emailTo!, payload);
          break;

        case 'zendesk':
          await this.dispatchZendesk(payload);
          break;
      }

      logger.info('Escalation triggered', {
        escalationId,
        sessionId: context.sessionId,
        trigger: context.trigger,
        destination: config.destination,
      });

      // Mark session as escalated
      await query(
        `UPDATE sessions SET escalated = true WHERE id = $1`,
        [context.sessionId]
      );

      return escalationId;
    } catch (error) {
      logger.error('Escalation failed', { error, context });

      // Log failed escalation
      await query(
        `UPDATE escalation_events
         SET success = false, error_message = $1
         WHERE session_id = $2 ORDER BY created_at DESC LIMIT 1`,
        [error instanceof Error ? error.message : 'Unknown error', context.sessionId]
      );

      throw error;
    }
  }

  /**
   * Dispatch to webhook
   */
  private async dispatchWebhook(url: string, payload: any): Promise<void> {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(`Webhook failed with status ${response.status}`);
    }

    logger.info('Webhook dispatched', { url, payload });
  }

  /**
   * Dispatch to email
   */
  private async dispatchEmail(to: string, payload: any): Promise<void> {
    // This would integrate with an email service like SendGrid, AWS SES, etc.
    logger.info('Email escalation', { to, payload });

    // Placeholder for email implementation
    // In production, integrate with email service
  }

  /**
   * Dispatch to Zendesk
   */
  private async dispatchZendesk(payload: any): Promise<void> {
    // This would integrate with Zendesk API
    logger.info('Zendesk escalation', { payload });

    // Placeholder for Zendesk implementation
    // In production, integrate with Zendesk API
  }

  /**
   * Get escalation events for a session
   */
  async getSessionEscalations(sessionId: string): Promise<any[]> {
    const result = await query(
      `SELECT * FROM escalation_events WHERE session_id = $1 ORDER BY created_at DESC`,
      [sessionId]
    );

    return result.rows;
  }

  /**
   * Get escalation statistics for a tenant
   */
  async getStats(tenantId: string, days = 30): Promise<{
    total: number;
    byTrigger: Record<string, number>;
    byDestination: Record<string, number>;
    successRate: number;
  }> {
    const result = await query(
      `SELECT
        COUNT(*) as total,
        trigger,
        destination,
        COUNT(*) FILTER (WHERE success = true) as successful
       FROM escalation_events ee
       JOIN sessions s ON ee.session_id = s.id
       WHERE s.tenant_id = $1
       AND ee.created_at > NOW() - INTERVAL '${days} days'
       GROUP BY trigger, destination`,
      [tenantId]
    );

    const byTrigger: Record<string, number> = {};
    const byDestination: Record<string, number> = {};
    let total = 0;
    let successful = 0;

    result.rows.forEach(row => {
      total += parseInt(row.total);
      successful += parseInt(row.successful);
      byTrigger[row.trigger] = (byTrigger[row.trigger] || 0) + parseInt(row.total);
      byDestination[row.destination] = (byDestination[row.destination] || 0) + parseInt(row.total);
    });

    return {
      total,
      byTrigger,
      byDestination,
      successRate: total > 0 ? successful / total : 0,
    };
  }

  /**
   * Test escalation endpoint
   */
  async testEscalation(config: EscalationConfig): Promise<void> {
    const testPayload = {
      test: true,
      timestamp: new Date().toISOString(),
      message: 'This is a test escalation',
    };

    switch (config.destination) {
      case 'webhook':
        if (config.webhookUrl) {
          await this.dispatchWebhook(config.webhookUrl, testPayload);
        }
        break;

      case 'email':
        if (config.emailTo) {
          await this.dispatchEmail(config.emailTo, testPayload);
        }
        break;

      case 'zendesk':
        await this.dispatchZendesk(testPayload);
        break;
    }
  }
}

// Export singleton instance
export const escalationService = new EscalationService();
