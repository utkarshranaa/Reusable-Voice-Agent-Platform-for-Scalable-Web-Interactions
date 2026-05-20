/**
 * WebSocket Client for SDK
 */

type WSMessage = any;
type WSMessageType = 'audio_chunk' | 'text_message' | 'end_of_utterance';

export class WebSocketClient {
  private ws: WebSocket | null = null;
  private apiUrl: string;
  private sessionId: string | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 1000;
  private eventListeners: Map<string, Array<(data: any) => void>>;

  constructor(apiUrl: string) {
    this.apiUrl = apiUrl;
    this.eventListeners = new Map();
  }

  /**
   * Connect to WebSocket server
   */
  async connect(token: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const wsUrl = this.apiUrl.replace('http', 'ws') + '/ws?token=' + token;

      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        this.reconnectAttempts = 0;
        this.emit('connected', {});
        resolve();
      };

      this.ws.onclose = (event) => {
        this.emit('disconnected', { reason: event.reason });
        this.attemptReconnect(token);
      };

      this.ws.onerror = (error) => {
        this.emit('error', { error: 'WebSocket error' });
        reject(error);
      };

      this.ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);

          if (message.type === 'connection_established') {
            this.sessionId = message.data.sessionId;
          }

          this.emit('message', message);
        } catch (error) {
          console.error('Failed to parse WebSocket message:', error);
        }
      };
    });
  }

  /**
   * Disconnect from server
   */
  disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.sessionId = null;
  }

  /**
   * Send a message
   */
  send(message: WSMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  /**
   * Send audio data
   */
  sendAudio(audioData: ArrayBuffer): void {
    const base64 = this.arrayBufferToBase64(audioData);
    this.send({
      type: 'audio_chunk',
      data: {
        audio: base64,
        format: 'webm',
      },
    });
  }

  /**
   * Add event listener
   */
  on(event: string, callback: (data: any) => void): void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, []);
    }
    this.eventListeners.get(event)!.push(callback);
  }

  /**
   * Remove event listener
   */
  off(event: string, callback: (data: any) => void): void {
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
  private emit(event: string, data: any): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      listeners.forEach(callback => callback(data));
    }
  }

  /**
   * Attempt to reconnect
   */
  private attemptReconnect(token: string): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.emit('error', { error: 'Max reconnect attempts reached' });
      return;
    }

    this.reconnectAttempts++;
    const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);

    setTimeout(() => {
      this.connect(token).catch(() => {
        // Will trigger another attempt
      });
    }, delay);
  }

  /**
   * Get current session ID
   */
  getSessionId(): string | null {
    return this.sessionId;
  }

  /**
   * Check if connected
   */
  isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  /**
   * Convert ArrayBuffer to base64
   */
  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  /**
   * Destroy the client
   */
  destroy(): void {
    this.disconnect();
    this.eventListeners.clear();
  }
}
