/**
 * VoiceAgent SDK - Main Client
 */

import type {
  VoiceAgentConfig,
  SessionMode,
  ConnectionState,
  SDKEvent,
} from './types/index.js';
import { WebSocketClient } from './websocket.js';
import { AudioProcessor } from './audio/processor.js';
import { WidgetUI } from './ui/widget.js';

export class VoiceAgent {
  private config: VoiceAgentConfig;
  private wsClient: WebSocketClient;
  private audioProcessor: AudioProcessor;
  private widgetUI: WidgetUI;
  private state: ConnectionState;
  private eventListeners: Map<string, Array<(data: any) => void>>;
  private currentMode: SessionMode;
  private isInitialized: boolean = false;

  constructor(config: VoiceAgentConfig) {
    this.config = config;
    this.state = { connected: false, connecting: false };
    this.currentMode = config.mode || 'auto';
    this.eventListeners = new Map();

    this.wsClient = new WebSocketClient(config.apiUrl);
    this.audioProcessor = new AudioProcessor();
    this.widgetUI = new WidgetUI(config.theme || {});

    this.setupEventHandlers();
  }

  /**
   * Initialize the SDK
   */
  async init(): Promise<void> {
    if (this.isInitialized) {
      return;
    }

    // Check browser capabilities
    const capabilities = this.checkCapabilities();
    if (!capabilities.microphone) {
      throw new Error('Microphone access is required for voice mode');
    }

    // Initialize UI
    await this.widgetUI.init();
    this.widgetUI.onToggle = () => this.toggle();

    this.isInitialized = true;
  }

  /**
   * Start a new session
   */
  async start(mode?: SessionMode): Promise<string> {
    await this.init();

    const sessionMode = mode || this.currentMode;

    // Create session via API
    const response = await fetch(`${this.config.apiUrl}/api/v1/sessions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': this.getApiKey(),
      },
      body: JSON.stringify({ mode: sessionMode }),
    });

    if (!response.ok) {
      throw new Error('Failed to create session');
    }

    const { id, token } = await response.json();

    // Connect WebSocket
    await this.wsClient.connect(token);

    this.currentMode = sessionMode;
    this.state.connected = true;

    this.emit('connected', { sessionId: id });

    return id;
  }

  /**
   * Stop the current session
   */
  async stop(resolved = false): Promise<void> {
    if (!this.state.connected) {
      return;
    }

    const sessionId = this.wsClient.getSessionId();

    // End session via API
    if (sessionId) {
      await fetch(`${this.config.apiUrl}/api/v1/sessions/${sessionId}/end`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': this.getApiKey(),
        },
        body: JSON.stringify({ resolved }),
      });
    }

    // Disconnect WebSocket
    this.wsClient.disconnect();

    this.state.connected = false;

    this.emit('disconnected', {});
  }

  /**
   * Send a text message
   */
  sendText(content: string): void {
    if (!this.state.connected) {
      throw new Error('Not connected');
    }

    this.wsClient.send({
      type: 'text_message',
      data: { content },
    });
  }

  /**
   * Start listening (voice mode)
   */
  async startListening(): Promise<void> {
    if (!this.state.connected) {
      throw new Error('Not connected');
    }

    await this.audioProcessor.start((audioData) => {
      this.wsClient.sendAudio(audioData);
    });

    this.widgetUI.setListening(true);
  }

  /**
   * Stop listening
   */
  stopListening(): void {
    this.audioProcessor.stop();
    this.widgetUI.setListening(false);

    // Send end of utterance
    this.wsClient.send({
      type: 'end_of_utterance',
    });
  }

  /**
   * Toggle listening state
   */
  async toggle(): Promise<void> {
    if (this.audioProcessor.isRecording()) {
      this.stopListening();
    } else {
      await this.startListening();
    }
  }

  /**
   * Show the widget
   */
  show(): void {
    this.widgetUI.show();
  }

  /**
   * Hide the widget
   */
  hide(): void {
    this.widgetUI.hide();
  }

  /**
   * Check connection state
   */
  getState(): ConnectionState {
    return { ...this.state };
  }

  /**
   * Add event listener
   */
  on(event: SDKEvent['type'], callback: (data: any) => void): void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, []);
    }
    this.eventListeners.get(event)!.push(callback);
  }

  /**
   * Remove event listener
   */
  off(event: SDKEvent['type'], callback: (data: any) => void): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      const index = listeners.indexOf(callback);
      if (index > -1) {
        listeners.splice(index, 1);
      }
    }
  }

  /**
   * Emit event to listeners
   */
  private emit(event: SDKEvent['type'], data: any): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      listeners.forEach(callback => callback(data));
    }
  }

  /**
   * Setup internal event handlers
   */
  private setupEventHandlers(): void {
    this.wsClient.on('connected', () => {
      this.state.connected = true;
      this.state.connecting = false;
    });

    this.wsClient.on('disconnected', (reason) => {
      this.state.connected = false;
      this.emit('disconnected', { reason });
    });

    this.wsClient.on('error', (error) => {
      this.state.error = error;
      this.emit('error', error);
    });

    this.wsClient.on('message', (message) => {
      this.handleMessage(message);
    });

    this.audioProcessor.on('level', (level) => {
      this.emit('audioLevel', { level, speaking: level > 0.1 });
    });
  }

  /**
   * Handle incoming WebSocket messages
   */
  private handleMessage(message: any): void {
    switch (message.type) {
      case 'transcript_partial':
      case 'transcript_final':
        this.emit('transcript', {
          sessionId: this.wsClient.getSessionId(),
          role: 'user',
          content: message.data.text,
          isFinal: message.type === 'transcript_final',
          timestamp: new Date(),
        });
        break;

      case 'response_text':
        this.emit('response', {
          sessionId: this.wsClient.getSessionId(),
          content: message.data.content,
          isStreaming: message.data.isStreaming || false,
          done: message.data.done || false,
        });

        if (message.data.done && this.config.onResponse) {
          this.config.onResponse({
            sessionId: this.wsClient.getSessionId(),
            content: message.data.content,
            isStreaming: false,
            done: true,
          });
        }
        break;

      case 'escalation_triggered':
        this.emit('escalation', {
          reason: message.data.reason,
          escalationId: message.data.escalationId,
        });

        if (this.config.onEscalate) {
          this.config.onEscalate({
            sessionId: this.wsClient.getSessionId(),
            reason: message.data.reason,
          });
        }
        break;

      default:
        break;
    }
  }

  /**
   * Check browser capabilities
   */
  private checkCapabilities(): { microphone: boolean; websockets: boolean } {
    return {
      microphone: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
      websockets: typeof WebSocket !== 'undefined',
    };
  }

  /**
   * Get API key from config or environment
   */
  private getApiKey(): string {
    // In a real implementation, this would come from config or be injected
    return '';
  }

  /**
   * Destroy the SDK instance
   */
  destroy(): void {
    this.stop();
    this.audioProcessor.destroy();
    this.widgetUI.destroy();
    this.wsClient.destroy();
    this.eventListeners.clear();
    this.isInitialized = false;
  }
}

/**
 * Initialize the VoiceAgent SDK
 */
export async function init(config: VoiceAgentConfig): Promise<VoiceAgent> {
  const agent = new VoiceAgent(config);
  await agent.init();
  return agent;
}
