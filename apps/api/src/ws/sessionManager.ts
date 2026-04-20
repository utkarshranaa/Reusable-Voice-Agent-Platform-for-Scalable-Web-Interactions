/**
 * WebSocket Session Manager
 * Manages active WebSocket sessions and their state
 */

import { randomUUID } from 'crypto';
import { setJSON, getJSON, del, delPattern } from '../db/redis.js';
import { logger } from '../utils/logger.js';

export interface SessionState {
  sessionId: string;
  tenantId: string;
  mode: 'voice' | 'text';
  socketId: string;
  startedAt: Date;
  lastActivityAt: Date;
  transcript: TranscriptEntry[];
  context?: Record<string, any>;
}

export interface TranscriptEntry {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  isFinal: boolean;
}

const SESSION_PREFIX = 'ws:session:';
const SESSION_TTL = 3600; // 1 hour

export class SessionManager {
  /**
   * Create a new session state
   */
  async createSession(tenantId: string, mode: 'voice' | 'text', socketId: string): Promise<SessionState> {
    const sessionId = randomUUID();
    const now = new Date();

    const state: SessionState = {
      sessionId,
      tenantId,
      mode,
      socketId,
      startedAt: now,
      lastActivityAt: now,
      transcript: [],
    };

    await this.saveSession(state);

    logger.info('Session created', {
      sessionId,
      tenantId,
      mode,
      socketId,
    });

    return state;
  }

  /**
   * Get session state
   */
  async getSession(sessionId: string): Promise<SessionState | null> {
    const key = `${SESSION_PREFIX}${sessionId}`;
    const data = await getJSON<SessionState>(key);

    if (!data) {
      return null;
    }

    // Convert date strings back to Date objects
    return {
      ...data,
      startedAt: new Date(data.startedAt),
      lastActivityAt: new Date(data.lastActivityAt),
      transcript: data.transcript.map((entry) => ({
        ...entry,
        timestamp: new Date(entry.timestamp),
      })),
    };
  }

  /**
   * Save session state
   */
  async saveSession(state: SessionState): Promise<void> {
    const key = `${SESSION_PREFIX}${state.sessionId}`;
    await setJSON(key, state, SESSION_TTL);
  }

  /**
   * Update session activity timestamp
   */
  async updateActivity(sessionId: string): Promise<void> {
    const state = await this.getSession(sessionId);
    if (state) {
      state.lastActivityAt = new Date();
      await this.saveSession(state);
    }
  }

  /**
   * Add transcript entry
   */
  async addTranscriptEntry(
    sessionId: string,
    entry: Omit<TranscriptEntry, 'timestamp'>
  ): Promise<void> {
    const state = await this.getSession(sessionId);
    if (!state) {
      throw new Error(`Session not found: ${sessionId}`);
    }

    state.transcript.push({
      ...entry,
      timestamp: new Date(),
    });

    // Keep only last 100 entries in memory
    if (state.transcript.length > 100) {
      state.transcript = state.transcript.slice(-100);
    }

    state.lastActivityAt = new Date();
    await this.saveSession(state);
  }

  /**
   * Update transcript entry (for partial -> final)
   */
  async updateTranscriptEntry(
    sessionId: string,
    index: number,
    updates: Partial<TranscriptEntry>
  ): Promise<void> {
    const state = await this.getSession(sessionId);
    if (!state) {
      throw new Error(`Session not found: ${sessionId}`);
    }

    if (index < 0 || index >= state.transcript.length) {
      throw new Error(`Invalid transcript index: ${index}`);
    }

    state.transcript[index] = {
      ...state.transcript[index],
      ...updates,
    };

    state.lastActivityAt = new Date();
    await this.saveSession(state);
  }

  /**
   * Update session socket ID
   */
  async updateSocketId(sessionId: string, socketId: string): Promise<void> {
    const state = await this.getSession(sessionId);
    if (!state) {
      throw new Error(`Session not found: ${sessionId}`);
    }

    state.socketId = socketId;
    state.lastActivityAt = new Date();
    await this.saveSession(state);
  }

  /**
   * Set session context data
   */
  async setContext(sessionId: string, context: Record<string, any>): Promise<void> {
    const state = await this.getSession(sessionId);
    if (!state) {
      throw new Error(`Session not found: ${sessionId}`);
    }

    state.context = {
      ...state.context,
      ...context,
    };

    state.lastActivityAt = new Date();
    await this.saveSession(state);
  }

  /**
   * Delete session
   */
  async deleteSession(sessionId: string): Promise<void> {
    const key = `${SESSION_PREFIX}${sessionId}`;
    await del(key);

    logger.info('Session deleted', { sessionId });
  }

  /**
   * Get all sessions for a tenant
   */
  async getTenantSessions(tenantId: string): Promise<SessionState[]> {
    // This would require scanning keys, which is not ideal
    // In production, maintain a separate index
    const sessions: SessionState[] = [];

    // For now, return empty array
    // TODO: Implement tenant session index
    return sessions;
  }

  /**
   * Clean up expired sessions
   */
  async cleanupExpiredSessions(): Promise<number> {
    // Redis TTL handles automatic cleanup
    // This method can be used for additional cleanup if needed
    return 0;
  }

  /**
   * Get session transcript
   */
  async getTranscript(sessionId: string): Promise<TranscriptEntry[]> {
    const state = await this.getSession(sessionId);
    return state?.transcript || [];
  }

  /**
   * Get recent conversation context (last N entries)
   */
  async getConversationContext(
    sessionId: string,
    count: number = 10
  ): Promise<TranscriptEntry[]> {
    const transcript = await this.getTranscript(sessionId);
    return transcript.slice(-count);
  }

  /**
   * Clear session transcript
   */
  async clearTranscript(sessionId: string): Promise<void> {
    const state = await this.getSession(sessionId);
    if (!state) {
      throw new Error(`Session not found: ${sessionId}`);
    }

    state.transcript = [];
    state.lastActivityAt = new Date();
    await this.saveSession(state);
  }
}

// Export singleton instance
export const sessionManager = new SessionManager();
