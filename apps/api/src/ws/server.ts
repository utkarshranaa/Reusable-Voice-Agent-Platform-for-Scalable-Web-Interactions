/**
 * WebSocket Server
 * Handles real-time bidirectional audio/text communication
 */

import { WebSocketServer, WebSocket } from 'ws';
import { IncomingMessage } from 'http';
import { logger } from '../utils/logger.js';
import { verifyAccessToken, type JwtPayload } from '../utils/auth.js';
import { UnauthorizedError } from '../utils/errors.js';
import { getUrlFromRequest } from 'ws';
import { randomUUID } from 'crypto';

export type MessageType =
  | 'audio_chunk'
  | 'text_message'
  | 'end_of_utterance'
  | 'transcript_partial'
  | 'transcript_final'
  | 'response_text'
  | 'response_audio'
  | 'escalation_triggered'
  | 'error';

export interface WSMessage {
  type: MessageType;
  data?: any;
  error?: {
    code: string;
    message: string;
  };
}

interface WSContext {
  socketId: string;
  tenantId: string;
  sessionId?: string;
  mode: 'voice' | 'text';
  connectedAt: Date;
}

declare module 'ws' {
  interface WebSocket {
    id: string;
    context?: WSContext;
  }
}

export class WSServer {
  private wss: WebSocketServer;
  private clients: Map<string, WebSocket> = new Map();

  constructor(options: { server: any; path?: string }) {
    this.wss = new WebSocketServer({
      server: options.server,
      path: options.path || '/ws',
    });

    this.setupServer();
  }

  private setupServer(): void {
    this.wss.on('connection', this.handleConnection.bind(this));

    this.wss.on('error', (error) => {
      logger.error('WebSocket server error', error);
    });

    // Ping interval to detect dead connections
    this.wss.on('close', () => {
      logger.info('WebSocket server closed');
    });

    // Set up heartbeat interval
    setInterval(() => {
      this heartbeat();
    }, 30000);
  }

  private async handleConnection(
    ws: WebSocket,
    req: IncomingMessage
  ): Promise<void> {
    const socketId = randomUUID();
    ws.id = socketId;

    try {
      // Authenticate the connection
      const token = this.extractToken(req);
      if (!token) {
        throw new UnauthorizedError('Authentication token required');
      }

      const payload = verifyAccessToken(token);

      // Validate session token
      if (payload.type !== 'session' || !payload.sessionId) {
        throw new UnauthorizedError('Invalid token type');
      }

      // Set up context
      ws.context = {
        socketId,
        tenantId: payload.tenantId,
        sessionId: payload.sessionId,
        mode: 'voice', // Default to voice, can be changed
        connectedAt: new Date(),
      };

      // Store client
      this.clients.set(socketId, ws);

      logger.info('WebSocket client connected', {
        socketId,
        tenantId: ws.context.tenantId,
        sessionId: ws.context.sessionId,
      });

      // Set up message handler
      ws.on('message', (data: Buffer) => {
        this.handleMessage(ws, data);
      });

      // Set up close handler
      ws.on('close', () => {
        this.handleDisconnect(ws);
      });

      // Set up error handler
      ws.on('error', (error) => {
        logger.error('WebSocket client error', {
          socketId,
          error: error.message,
        });
        ws.close();
      });

      // Send welcome message
      this.send(ws, {
        type: 'connection_established',
        data: {
          socketId,
          sessionId: ws.context.sessionId,
        },
      });
    } catch (error) {
      logger.error('WebSocket connection failed', {
        socketId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      this.sendError(ws, {
        code: 'AUTH_FAILED',
        message: error instanceof Error ? error.message : 'Authentication failed',
      });

      ws.close();
    }
  }

  private handleMessage(ws: WebSocket, data: Buffer): void {
    try {
      const message: WSMessage = JSON.parse(data.toString());
      const { socketId, context } = ws;

      if (!context) {
        this.sendError(ws, {
          code: 'NO_CONTEXT',
          message: 'No context established',
        });
        return;
      }

      logger.debug('WebSocket message received', {
        socketId,
        type: message.type,
      });

      // Route message to appropriate handler
      switch (message.type) {
        case 'audio_chunk':
          // Handle audio chunk
          this.handleAudioChunk(ws, message.data);
          break;

        case 'text_message':
          // Handle text message
          this.handleTextMessage(ws, message.data);
          break;

        case 'end_of_utterance':
          // Handle end of utterance
          this.handleEndOfUtterance(ws);
          break;

        default:
          logger.warn('Unknown message type', {
            socketId,
            type: message.type,
          });
          this.sendError(ws, {
            code: 'UNKNOWN_MESSAGE_TYPE',
            message: `Unknown message type: ${message.type}`,
          });
      }
    } catch (error) {
      logger.error('Failed to handle WebSocket message', {
        socketId: ws.id,
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      this.sendError(ws, {
        code: 'MESSAGE_PARSE_ERROR',
        message: 'Failed to parse message',
      });
    }
  }

  private handleAudioChunk(ws: WebSocket, data: any): void {
    // Audio chunk processing will be handled by voice pipeline
    logger.debug('Audio chunk received', {
      socketId: ws.id,
      size: data?.length || 0,
    });

    // TODO: Send to STT service
  }

  private handleTextMessage(ws: WebSocket, data: any): void {
    const { content } = data;

    if (!content || typeof content !== 'string') {
      this.sendError(ws, {
        code: 'INVALID_MESSAGE',
        message: 'Text message must have content',
      });
      return;
    }

    logger.debug('Text message received', {
      socketId: ws.id,
      content: content.substring(0, 100),
    });

    // TODO: Send to LLM service
  }

  private handleEndOfUtterance(ws: WebSocket): void {
    logger.debug('End of utterance signal received', {
      socketId: ws.id,
    });

    // TODO: Trigger final processing and response generation
  }

  private handleDisconnect(ws: WebSocket): void {
    const { socketId, context } = ws;

    logger.info('WebSocket client disconnected', {
      socketId,
      tenantId: context?.tenantId,
      sessionId: context?.sessionId,
    });

    this.clients.delete(socketId);

    // TODO: Clean up session state
  }

  private heartbeat(): void {
    this.wss.clients.forEach((ws) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.ping();
      }
    });
  }

  private extractToken(req: IncomingMessage): string | null {
    const url = new URL(req.url || '', `http://${req.headers.host}`);
    return url.searchParams.get('token');
  }

  private send(ws: WebSocket, message: Omit<WSMessage, 'error'>): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }

  private sendError(ws: WebSocket, error: { code: string; message: string }): void {
    this.send(ws, {
      type: 'error',
      error,
    });
  }

  /**
   * Send a message to a specific socket
   */
  public sendToSocket(socketId: string, message: Omit<WSMessage, 'error'>): boolean {
    const ws = this.clients.get(socketId);
    if (ws && ws.readyState === WebSocket.OPEN) {
      this.send(ws, message);
      return true;
    }
    return false;
  }

  /**
   * Send a message to all sockets in a session
   */
  public sendToSession(sessionId: string, message: Omit<WSMessage, 'error'>): void {
    for (const [socketId, ws] of this.clients) {
      if (ws.context?.sessionId === sessionId && ws.readyState === WebSocket.OPEN) {
        this.send(ws, message);
      }
    }
  }

  /**
   * Send a message to all sockets for a tenant
   */
  public sendToTenant(tenantId: string, message: Omit<WSMessage, 'error'>): void {
    for (const [socketId, ws] of this.clients) {
      if (ws.context?.tenantId === tenantId && ws.readyState === WebSocket.OPEN) {
        this.send(ws, message);
      }
    }
  }

  /**
   * Get connected clients count
   */
  public getConnectedCount(): number {
    return this.clients.size;
  }

  /**
   * Close all connections
   */
  public close(): void {
    this.wss.close();
  }
}
