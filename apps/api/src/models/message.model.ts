/**
 * Message Model
 * Represents a message within a session
 */

export type MessageRole = 'user' | 'assistant';

export interface Message {
  id: string;
  session_id: string;
  role: MessageRole;
  content: string;
  intent: string | null;
  confidence: number | null;
  created_at: Date;
  metadata?: Record<string, any>;
}

export interface CreateMessageInput {
  session_id: string;
  role: MessageRole;
  content: string;
  intent?: string;
  confidence?: number;
  metadata?: Record<string, any>;
}

export interface MessageWithIntent extends Message {
  intent: string;
  confidence: number;
}
