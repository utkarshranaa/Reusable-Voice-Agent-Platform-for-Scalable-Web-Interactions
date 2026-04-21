/**
 * WebSocket Message Protocol Types
 */

export type ClientMessageType =
  | 'audio_chunk'
  | 'text_message'
  | 'end_of_utterance'
  | 'config_update'
  | 'ping';

export type ServerMessageType =
  | 'connection_established'
  | 'transcript_partial'
  | 'transcript_final'
  | 'response_text'
  | 'response_audio'
  | 'response_start'
  | 'response_end'
  | 'escalation_triggered'
  | 'error'
  | 'pong';

export interface BaseMessage {
  type: ClientMessageType | ServerMessageType;
  id?: string;
  timestamp?: number;
}

// Client messages

export interface AudioChunkMessage extends BaseMessage {
  type: 'audio_chunk';
  data: {
    audio: string; // base64 encoded
    format: 'wav' | 'mp3' | 'opus';
    sampleRate?: number;
    isFinal?: boolean;
  };
}

export interface TextMessageMessage extends BaseMessage {
  type: 'text_message';
  data: {
    content: string;
  };
}

export interface EndOfUtteranceMessage extends BaseMessage {
  type: 'end_of_utterance';
  data?: {
    finalTranscript?: string;
  };
}

export interface ConfigUpdateMessage extends BaseMessage {
  type: 'config_update';
  data: {
    mode?: 'voice' | 'text';
    language?: string;
  };
}

export interface PingMessage extends BaseMessage {
  type: 'ping';
}

// Server messages

export interface ConnectionEstablishedMessage extends BaseMessage {
  type: 'connection_established';
  data: {
    socketId: string;
    sessionId: string;
    serverTime: number;
  };
}

export interface TranscriptPartialMessage extends BaseMessage {
  type: 'transcript_partial';
  data: {
    text: string;
    isFinal: boolean;
    confidence?: number;
  };
}

export interface TranscriptFinalMessage extends BaseMessage {
  type: 'transcript_final';
  data: {
    text: string;
    confidence?: number;
    language?: string;
  };
}

export interface ResponseTextMessage extends BaseMessage {
  type: 'response_text';
  data: {
    content: string;
    isStreaming?: boolean;
    done?: boolean;
  };
}

export interface ResponseAudioMessage extends BaseMessage {
  type: 'response_audio';
  data: {
    audio: string; // base64 encoded
    format: 'wav' | 'mp3' | 'opus';
    isFinal: boolean;
  };
}

export interface ResponseStartMessage extends BaseMessage {
  type: 'response_start';
  data: {
    requestId: string;
  };
}

export interface ResponseEndMessage extends BaseMessage {
  type: 'response_end';
  data: {
    requestId: string;
    success: boolean;
    error?: string;
  };
}

export interface EscalationTriggeredMessage extends BaseMessage {
  type: 'escalation_triggered';
  data: {
    reason: string;
    destination: string;
    escalationId: string;
  };
}

export interface ErrorMessage extends BaseMessage {
  type: 'error';
  error: {
    code: string;
    message: string;
    details?: any;
  };
}

export interface PongMessage extends BaseMessage {
  type: 'pong';
  data?: {
    serverTime: number;
  };
}

// Union types

export type ClientMessage =
  | AudioChunkMessage
  | TextMessageMessage
  | EndOfUtteranceMessage
  | ConfigUpdateMessage
  | PingMessage;

export type ServerMessage =
  | ConnectionEstablishedMessage
  | TranscriptPartialMessage
  | TranscriptFinalMessage
  | ResponseTextMessage
  | ResponseAudioMessage
  | ResponseStartMessage
  | ResponseEndMessage
  | EscalationTriggeredMessage
  | ErrorMessage
  | PongMessage;

export type WSMessage = ClientMessage | ServerMessage;

// Message builders

export function createConnectionEstablishedMessage(
  socketId: string,
  sessionId: string
): ConnectionEstablishedMessage {
  return {
    type: 'connection_established',
    data: {
      socketId,
      sessionId,
      serverTime: Date.now(),
    },
  };
}

export function createTranscriptPartialMessage(text: string, isFinal = false): TranscriptPartialMessage {
  return {
    type: 'transcript_partial',
    data: {
      text,
      isFinal,
    },
  };
}

export function createTranscriptFinalMessage(text: string, confidence?: number): TranscriptFinalMessage {
  return {
    type: 'transcript_final',
    data: {
      text,
      confidence,
    },
  };
}

export function createResponseTextMessage(content: string, isStreaming = false, done = false): ResponseTextMessage {
  return {
    type: 'response_text',
    data: {
      content,
      isStreaming,
      done,
    },
  };
}

export function createResponseAudioMessage(audio: string, format: 'wav' | 'mp3' | 'opus', isFinal: boolean): ResponseAudioMessage {
  return {
    type: 'response_audio',
    data: {
      audio,
      format,
      isFinal,
    },
  };
}

export function createErrorMessage(code: string, message: string, details?: any): ErrorMessage {
  return {
    type: 'error',
    error: {
      code,
      message,
      details,
    },
  };
}

export function createEscalationTriggeredMessage(
  reason: string,
  destination: string,
  escalationId: string
): EscalationTriggeredMessage {
  return {
    type: 'escalation_triggered',
    data: {
      reason,
      destination,
      escalationId,
    },
  };
}
