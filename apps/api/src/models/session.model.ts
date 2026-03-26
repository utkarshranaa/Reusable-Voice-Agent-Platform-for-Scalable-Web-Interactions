/**
 * Session Model
 * Represents a conversation session
 */

export type SessionMode = 'voice' | 'text';

export interface Session {
  id: string;
  tenant_id: string;
  started_at: Date;
  ended_at: Date | null;
  mode: SessionMode;
  resolved: boolean;
  escalated: boolean;
  metadata?: Record<string, any>;
}

export interface CreateSessionInput {
  tenant_id: string;
  mode: SessionMode;
  metadata?: Record<string, any>;
}

export interface UpdateSessionInput {
  ended_at?: Date;
  resolved?: boolean;
  escalated?: boolean;
  metadata?: Record<string, any>;
}

export interface SessionWithMessages extends Session {
  messages: Message[];
}

export interface SessionStats {
  total_sessions: number;
  resolved_sessions: number;
  escalated_sessions: number;
  voice_sessions: number;
  text_sessions: number;
  resolution_rate: number;
  escalation_rate: number;
}

import { Message } from './message.model';
