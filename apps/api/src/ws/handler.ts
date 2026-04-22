/**
 * WebSocket Message Handler
 * Processes incoming WebSocket messages and routes to appropriate services
 */

import { WebSocket } from 'ws';
import { sessionManager } from './sessionManager.js';
import { logger } from '../utils/logger.js';
import type { ClientMessage, ServerMessage } from './messages.js';
import { createTranscriptPartialMessage, createTranscriptFinalMessage, createErrorMessage } from './messages.js';
import { randomUUID } from 'crypto';

declare module 'ws' {
  interface WebSocket {
    id: string;
    context?: any;
  }
}

export class WSMessageHandler {
  /**
   * Handle incoming message from client
   */
  async handleMessage(ws: WebSocket, message: ClientMessage): Promise<void> {
    const { socketId, context } = ws;

    if (!context) {
      this.sendError(ws, 'NO_CONTEXT', 'No context established');
      return;
    }

    try {
      // Update session activity
      await sessionManager.updateActivity(context.sessionId);

      switch (message.type) {
        case 'audio_chunk':
          await this.handleAudioChunk(ws, message);
          break;

        case 'text_message':
          await this.handleTextMessage(ws, message);
          break;

        case 'end_of_utterance':
          await this.handleEndOfUtterance(ws, message);
          break;

        case 'config_update':
          await this.handleConfigUpdate(ws, message);
          break;

        case 'ping':
          this.handlePing(ws);
          break;

        default:
          logger.warn('Unknown message type', {
            socketId,
            type: (message as any).type,
          });
      }
    } catch (error) {
      logger.error('Error handling message', {
        socketId,
        type: message.type,
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      this.sendError(ws, 'MESSAGE_ERROR', 'Failed to process message');
    }
  }

  /**
   * Handle audio chunk
   */
  private async handleAudioChunk(ws: WebSocket, message: any): Promise<void> {
    const { socketId, context } = ws;

    if (!message.data || !message.data.audio) {
      this.sendError(ws, 'INVALID_AUDIO', 'Audio data is required');
      return;
    }

    logger.debug('Audio chunk received', {
      socketId,
      size: message.data.audio.length,
      format: message.data.format,
      isFinal: message.data.isFinal || false,
    });

    // TODO: Send audio to STT service
    // For now, just acknowledge
  }

  /**
   * Handle text message
   */
  private async handleTextMessage(ws: WebSocket, message: any): Promise<void> {
    const { socketId, context } = ws;

    if (!message.data || !message.data.content) {
      this.sendError(ws, 'INVALID_MESSAGE', 'Message content is required');
      return;
    }

    const content = message.data.content;

    logger.info('Text message received', {
      socketId,
      sessionId: context.sessionId,
      content: content.substring(0, 100),
    });

    // Add to transcript
    await sessionManager.addTranscriptEntry(context.sessionId, {
      role: 'user',
      content,
      isFinal: true,
    });

    // TODO: Send to LLM service for response
    // For now, echo back
    this.sendMessage(ws, {
      type: 'response_text',
      data: {
        content: `Received: ${content}`,
        isStreaming: false,
        done: true,
      },
    });
  }

  /**
   * Handle end of utterance
   */
  private async handleEndOfUtterance(ws: WebSocket, message: any): Promise<void> {
    const { socketId, context } = ws;

    logger.info('End of utterance', {
      socketId,
      sessionId: context.sessionId,
      finalTranscript: message.data?.finalTranscript,
    });

    // If we have a final transcript, add it
    if (message.data?.finalTranscript) {
      await sessionManager.addTranscriptEntry(context.sessionId, {
        role: 'user',
        content: message.data.finalTranscript,
        isFinal: true,
      });
    }

    // TODO: Trigger final STT processing and LLM response
  }

  /**
   * Handle config update
   */
  private async handleConfigUpdate(ws: WebSocket, message: any): Promise<void> {
    const { socketId, context } = ws;

    logger.info('Config update', {
      socketId,
      sessionId: context.sessionId,
      config: message.data,
    });

    // Update session context with new config
    await sessionManager.setContext(context.sessionId, {
      ...message.data,
    });

    // TODO: Apply config changes to voice pipeline
  }

  /**
   * Handle ping
   */
  private handlePing(ws: WebSocket): void {
    this.sendMessage(ws, {
      type: 'pong',
      data: {
        serverTime: Date.now(),
      },
    });
  }

  /**
   * Send message to client
   */
  sendMessage(ws: WebSocket, message: ServerMessage): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }

  /**
   * Send error message to client
   */
  sendError(ws: WebSocket, code: string, message: string, details?: any): void {
    this.sendMessage(ws, createErrorMessage(code, message, details));
  }

  /**
   * Send partial transcript
   */
  async sendPartialTranscript(sessionId: string, text: string, socketId: string): Promise<void> {
    // This would be called by the STT service
    logger.debug('Sending partial transcript', { sessionId, text });

    // Add to transcript as non-final
    await sessionManager.addTranscriptEntry(sessionId, {
      role: 'user',
      content: text,
      isFinal: false,
    });

    // Send to client
    // Note: In real implementation, we'd need to get the WS instance
  }

  /**
   * Send final transcript
   */
  async sendFinalTranscript(sessionId: string, text: string, confidence?: number): Promise<void> {
    logger.info('Sending final transcript', { sessionId, text });

    // Update last transcript entry to final
    const state = await sessionManager.getSession(sessionId);
    if (state) {
      const lastIndex = state.transcript.length - 1;
      if (lastIndex >= 0 && !state.transcript[lastIndex].isFinal) {
        await sessionManager.updateTranscriptEntry(sessionId, lastIndex, {
          content: text,
          isFinal: true,
        });
      }
    }

    // Send to client
    // Note: In real implementation, we'd need to get the WS instance
  }

  /**
   * Send text response
   */
  async sendTextResponse(sessionId: string, content: string, isStreaming = false): Promise<void> {
    logger.debug('Sending text response', { sessionId, content });

    // Add to transcript
    await sessionManager.addTranscriptEntry(sessionId, {
      role: 'assistant',
      content,
      isFinal: !isStreaming,
    });

    // Send to client
    // Note: In real implementation, we'd need to get the WS instance
  }

  /**
   * Send audio response
   */
  async sendAudioResponse(sessionId: string, audio: string, format: string, isFinal: boolean): Promise<void> {
    logger.debug('Sending audio response', { sessionId, size: audio.length, isFinal });

    // Send to client
    // Note: In real implementation, we'd need to get the WS instance
  }
}

// Export singleton
export const wsMessageHandler = new WSMessageHandler();
