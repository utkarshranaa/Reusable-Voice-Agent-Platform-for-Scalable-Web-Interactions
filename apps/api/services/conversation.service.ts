/**
 * Conversation Context Manager
 * Manages conversation history and context for AI interactions
 */

import { query } from '../db/connection.js';
import { getJSON, setJSON } from '../db/redis.js';
import { logger } from '../utils/logger.js';
import type { Message } from './llm.service.js';

export interface ConversationTurn {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  intent?: string;
  confidence?: number;
}

export interface ConversationContext {
  sessionId: string;
  tenantId: string;
  turns: ConversationTurn[];
  maxTurns: number;
  persona?: string;
  knowledgeBaseIds?: string[];
  metadata?: Record<string, any>;
}

const CONTEXT_TTL = 3600; // 1 hour
const DEFAULT_MAX_TURNS = 10;

export class ConversationService {
  /**
   * Get conversation context for a session
   */
  async getContext(sessionId: string): Promise<ConversationContext | null> {
    const key = `conversation:${sessionId}`;
    const data = await getJSON<ConversationContext>(key);

    if (!data) {
      return null;
    }

    // Convert timestamps back to Date objects
    data.turns = data.turns.map(turn => ({
      ...turn,
      timestamp: new Date(turn.timestamp),
    }));

    return data;
  }

  /**
   * Create new conversation context
   */
  async createContext(
    sessionId: string,
    tenantId: string,
    options: {
      maxTurns?: number;
      persona?: string;
      knowledgeBaseIds?: string[];
      metadata?: Record<string, any>;
    } = {}
  ): Promise<ConversationContext> {
    const context: ConversationContext = {
      sessionId,
      tenantId,
      turns: [],
      maxTurns: options.maxTurns || DEFAULT_MAX_TURNS,
      persona: options.persona,
      knowledgeBaseIds: options.knowledgeBaseIds,
      metadata: options.metadata,
    };

    await this.saveContext(context);
    return context;
  }

  /**
   * Save conversation context
   */
  async saveContext(context: ConversationContext): Promise<void> {
    const key = `conversation:${context.sessionId}`;
    await setJSON(key, context, CONTEXT_TTL);
  }

  /**
   * Add a conversation turn
   */
  async addTurn(
    sessionId: string,
    turn: Omit<ConversationTurn, 'timestamp'>
  ): Promise<void> {
    const context = await this.getContext(sessionId);
    if (!context) {
      throw new Error(`No conversation context found for session ${sessionId}`);
    }

    context.turns.push({
      ...turn,
      timestamp: new Date(),
    });

    // Keep only the last maxTurns
    if (context.turns.length > context.maxTurns) {
      context.turns = context.turns.slice(-context.maxTurns);
    }

    await this.saveContext(context);
  }

  /**
   * Get recent turns as Messages for LLM
   */
  async getRecentMessages(
    sessionId: string,
    count?: number
  ): Promise<Message[]> {
    const context = await this.getContext(sessionId);
    if (!context) {
      return [];
    }

    const turns = count ? context.turns.slice(-count) : context.turns;

    return turns.map(turn => ({
      role: turn.role,
      content: turn.content,
    }));
  }

  /**
   * Get conversation summary
   */
  async getSummary(sessionId: string): Promise<string> {
    const context = await this.getContext(sessionId);
    if (!context || context.turns.length === 0) {
      return 'No conversation history.';
    }

    const summaries = context.turns.map(turn => {
      const role = turn.role === 'user' ? 'User' : 'Assistant';
      return `${role}: ${turn.content.substring(0, 50)}${turn.content.length > 50 ? '...' : ''}`;
    });

    return summaries.join('\n');
  }

  /**
   * Clear conversation history
   */
  async clearHistory(sessionId: string): Promise<void> {
    const context = await this.getContext(sessionId);
    if (context) {
      context.turns = [];
      await this.saveContext(context);
    }
  }

  /**
   * Update conversation metadata
   */
  async updateMetadata(
    sessionId: string,
    metadata: Record<string, any>
  ): Promise<void> {
    const context = await this.getContext(sessionId);
    if (!context) {
      throw new Error(`No conversation context found for session ${sessionId}`);
    }

    context.metadata = {
      ...context.metadata,
      ...metadata,
    };

    await this.saveContext(context);
  }

  /**
   * Persist conversation to database
   */
  async persistConversation(sessionId: string): Promise<void> {
    const context = await this.getContext(sessionId);
    if (!context) {
      return;
    }

    // Save to database for permanent storage
    for (const turn of context.turns) {
      await query(
        `INSERT INTO messages (session_id, role, content, intent, confidence, created_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT DO NOTHING`,
        [sessionId, turn.role, turn.content, turn.intent || null, turn.confidence || null, turn.timestamp]
      );
    }

    logger.info('Conversation persisted', { sessionId, turns: context.turns.length });
  }

  /**
   * Load conversation from database
   */
  async loadConversation(sessionId: string): Promise<ConversationContext | null> {
    const result = await query(
      `SELECT role, content, intent, confidence, created_at
       FROM messages
       WHERE session_id = $1
       ORDER BY created_at ASC`,
      [sessionId]
    );

    if (result.rows.length === 0) {
      return null;
    }

    const turns: ConversationTurn[] = result.rows.map(row => ({
      role: row.role,
      content: row.content,
      intent: row.intent,
      confidence: row.confidence,
      timestamp: row.created_at,
    }));

    // Also get session info
    const sessionResult = await query(
      `SELECT tenant_id FROM sessions WHERE id = $1`,
      [sessionId]
    );

    if (sessionResult.rows.length === 0) {
      return null;
    }

    const context: ConversationContext = {
      sessionId,
      tenantId: sessionResult.rows[0].tenant_id,
      turns: turns.slice(-DEFAULT_MAX_TURNS),
      maxTurns: DEFAULT_MAX_TURNS,
    };

    // Cache in Redis
    await this.saveContext(context);

    return context;
  }

  /**
   * Get conversation statistics
   */
  async getStatistics(sessionId: string): Promise<{
    totalTurns: number;
    userTurns: number;
    assistantTurns: number;
    averageTurnLength: number;
  }> {
    const context = await this.getContext(sessionId);
    if (!context) {
      return {
        totalTurns: 0,
        userTurns: 0,
        assistantTurns: 0,
        averageTurnLength: 0,
      };
    }

    const userTurns = context.turns.filter(t => t.role === 'user');
    const assistantTurns = context.turns.filter(t => t.role === 'assistant');
    const totalLength = context.turns.reduce((sum, t) => sum + t.content.length, 0);

    return {
      totalTurns: context.turns.length,
      userTurns: userTurns.length,
      assistantTurns: assistantTurns.length,
      averageTurnLength: context.turns.length > 0 ? totalLength / context.turns.length : 0,
    };
  }
}

// Export singleton instance
export const conversationService = new ConversationService();
