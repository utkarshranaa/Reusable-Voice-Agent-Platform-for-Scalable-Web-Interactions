/**
 * Browser SDK Type Definitions
 */

export interface VoiceAgentConfig {
  tenantId: string;
  apiUrl: string;
  persona?: {
    name?: string;
    tone?: 'professional' | 'friendly' | 'concise';
    voiceId?: string;
  };
  knowledgeBase?: string[];
  mode?: 'voice' | 'text' | 'auto';
  escalation?: {
    confidenceThreshold?: number;
    destination?: 'webhook' | 'email';
    webhookUrl?: string;
    emailTo?: string;
  };
  theme?: {
    primaryColor?: string;
    position?: 'bottom-right' | 'bottom-left';
    customCss?: string;
  };
  onEscalate?: (context: SessionContext) => void;
  onSessionEnd?: (summary: SessionSummary) => void;
  onTranscript?: (transcript: TranscriptEvent) => void;
  onResponse?: (response: ResponseEvent) => void;
  onError?: (error: ErrorEvent) => void;
}

export type SessionMode = 'voice' | 'text';

export interface SessionContext {
  sessionId: string;
  tenantId: string;
  mode: SessionMode;
  startedAt: Date;
}

export interface SessionSummary {
  sessionId: string;
  duration: number;
  messages: number;
  resolved: boolean;
  escalated: boolean;
}

export interface TranscriptEvent {
  sessionId: string;
  role: 'user' | 'assistant';
  content: string;
  isFinal: boolean;
  timestamp: Date;
}

export interface ResponseEvent {
  sessionId: string;
  content: string;
  isStreaming: boolean;
  done: boolean;
}

export interface ErrorEvent {
  sessionId: string;
  code: string;
  message: string;
}

export interface ConnectionState {
  connected: boolean;
  connecting: boolean;
  error?: string;
}

export interface AudioLevel {
  level: number;
  speaking: boolean;
}

export type SDKEvent =
  | { type: 'connected'; data: { sessionId: string } }
  | { type: 'disconnected'; data?: { reason?: string } }
  | { type: 'transcript'; data: TranscriptEvent }
  | { type: 'response'; data: ResponseEvent }
  | { type: 'escalation'; data: { reason: string; escalationId: string } }
  | { type: 'error'; data: ErrorEvent }
  | { type: 'audioLevel'; data: AudioLevel };
