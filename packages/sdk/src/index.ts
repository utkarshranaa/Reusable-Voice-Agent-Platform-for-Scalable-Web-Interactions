/**
 * VoiceAgent SDK - Main Export
 */

export { VoiceAgent, init } from './client.js';
export type {
  VoiceAgentConfig,
  SessionMode,
  ConnectionState,
  SDKEvent,
  SessionContext,
  SessionSummary,
  TranscriptEvent,
  ResponseEvent,
  ErrorEvent,
  AudioLevel,
} from './types/index.js';
export { WebSocketClient } from './websocket.js';
export { AudioProcessor } from './audio/processor.js';
export { WidgetUI } from './ui/widget.js';

// Global instance
declare global {
  interface Window {
    VoiceAgent: {
      init: typeof init;
    };
  }
}

// Auto-expose to window for browser use
if (typeof window !== 'undefined') {
  window.VoiceAgent = { init };
}
