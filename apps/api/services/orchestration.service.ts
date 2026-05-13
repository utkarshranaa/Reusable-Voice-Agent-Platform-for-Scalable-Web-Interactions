/**
 * Response Orchestration Service
 * Coordinates STT, LLM, and TTS for voice agent responses
 */

import { sttService } from './stt.service.js';
import { llmService } from './llm.service.js';
import { ttsService } from './tts.service.js';
import { ragService } from './rag.service.js';
import { conversationService } from './conversation.service.js';
import { escalationService } from './escalation.service.js';
import { sessionService } from './session.service.js';
import { wsMessageHandler } from '../ws/handler.js';
import { logger } from '../utils/logger.js';
import type { Session } from '../models/session.model.js';

export interface VoiceAgentConfig {
  tenantId: string;
  sessionId: string;
  persona: string;
  knowledgeBaseIds?: string[];
  escalation: {
    confidenceThreshold: number;
    destination: string;
    webhookUrl?: string;
    emailTo?: string;
  };
  voiceId?: string;
}

export interface RequestContext {
  transcript: string;
  isFinal: boolean;
  confidence: number;
}

export class OrchestrationService {
  private activeSessions = new Map<string, VoiceAgentConfig>();

  /**
   * Initialize a session for voice agent
   */
  async initializeSession(config: VoiceAgentConfig): Promise<void> {
    // Create conversation context
    await conversationService.createContext(
      config.sessionId,
      config.tenantId,
      {
        persona: config.persona,
        knowledgeBaseIds: config.knowledgeBaseIds,
      }
    );

    // Store config
    this.activeSessions.set(config.sessionId, config);

    logger.info('Voice agent session initialized', {
      sessionId: config.sessionId,
      tenantId: config.tenantId,
    });
  }

  /**
   * Process audio chunk and return transcript
   */
  async processAudio(
    sessionId: string,
    audioBuffer: Buffer
  ): Promise<{
    transcript: string;
    isFinal: boolean;
    confidence: number;
  }> {
    const config = this.activeSessions.get(sessionId);
    if (!config) {
      throw new Error(`Session not initialized: ${sessionId}`);
    }

    // This would use the STT service
    // For now, return a placeholder
    return {
      transcript: '',
      isFinal: false,
      confidence: 0,
    };
  }

  /**
   * Process user text and generate response
   */
  async processText(
    sessionId: string,
    text: string,
    confidence: number = 1.0
  ): Promise<{
    response: string;
    intent?: string;
    confidence: number;
    shouldEscalate: boolean;
  }> {
    const config = this.activeSessions.get(sessionId);
    if (!config) {
      throw new Error(`Session not initialized: ${sessionId}`);
    }

    // Get conversation history
    const history = await conversationService.getRecentMessages(sessionId, 10);

    // Add user message to conversation
    await conversationService.addTurn(sessionId, {
      role: 'user',
      content: text,
      confidence,
    });

    // Check for escalation triggers
    const shouldEscalate = escalationService.shouldEscalate(confidence, config.escalation);

    if (shouldEscalate) {
      // Trigger escalation
      await this.triggerEscalation(sessionId, text, confidence);
      return {
        response: "I'm connecting you with a human agent who can better assist you.",
        confidence,
        shouldEscalate: true,
      };
    }

    // Search knowledge base if configured
    let context = '';
    if (config.knowledgeBaseIds && config.knowledgeBaseIds.length > 0) {
      const searchResults = await ragService.search(config.tenantId, text, 3);
      if (searchResults.length > 0) {
        context = ragService.buildContext(searchResults);
      }
    }

    // Build system prompt
    const systemPrompt = llmService.buildSystemPrompt(config.persona, context);

    // Build messages for LLM
    const messages = [
      { role: 'system' as const, content: systemPrompt },
      ...history,
      { role: 'user' as const, content: text },
    ];

    // Generate response
    const response = await llmService.generate(messages);

    // Extract intent
    const intentResult = await llmService.extractIntent(text, context);

    // Add assistant response to conversation
    await conversationService.addTurn(sessionId, {
      role: 'assistant',
      content: response.content,
      intent: intentResult.intent,
      confidence: intentResult.confidence,
    });

    // Persist to database periodically
    await conversationService.persistConversation(sessionId);

    return {
      response: response.content,
      intent: intentResult.intent,
      confidence: intentResult.confidence,
      shouldEscalate: false,
    };
  }

  /**
   * Process streaming response
   */
  async processStream(
    sessionId: string,
    text: string,
    onChunk: (chunk: string) => void,
    onComplete: () => void,
    onError: (error: Error) => void
  ): Promise<void> {
    const config = this.activeSessions.get(sessionId);
    if (!config) {
      throw new Error(`Session not initialized: ${sessionId}`);
    }

    const history = await conversationService.getRecentMessages(sessionId, 10);

    const messages = [
      { role: 'system' as const, content: llmService.buildSystemPrompt(config.persona) },
      ...history,
      { role: 'user' as const, content: text },
    ];

    await llmService.generateStream(messages, {
      onContent: onChunk,
      onEnd: onComplete,
      onError,
    });
  }

  /**
   * Synthesize speech from text
   */
  async synthesize(
    sessionId: string,
    text: string,
    onChunk: (chunk: Buffer) => void
  ): Promise<void> {
    const config = this.activeSessions.get(sessionId);
    if (!config) {
      throw new Error(`Session not initialized: ${sessionId}`);
    }

    const voiceId = config.voiceId || ttsService.getDefaultVoice();

    await ttsService.synthesizeStream(text, {
      onChunk,
      onEnd: () => {
        logger.debug('TTS stream complete', { sessionId });
      },
      onError: (error) => {
        logger.error('TTS stream error', { sessionId, error });
      },
    }, { voiceId });
  }

  /**
   * Trigger escalation
   */
  private async triggerEscalation(
    sessionId: string,
    lastMessage: string,
    confidence: number
  ): Promise<void> {
    const config = this.activeSessions.get(sessionId);
    if (!config) {
      return;
    }

    const summary = await conversationService.getSummary(sessionId);
    const recent = await conversationService.getRecentMessages(sessionId, 5);
    const lastMessages = recent.map(m => `${m.role}: ${m.content}`);

    await escalationService.trigger({
      sessionId,
      tenantId: config.tenantId,
      trigger: 'low_confidence',
      reason: `Confidence score ${confidence} below threshold ${config.escalation.confidenceThreshold}`,
      conversationSummary: summary,
      lastMessages,
    }, config.escalation);

    // Mark session as escalated
    await sessionService.markEscalated(sessionId);
  }

  /**
   * Check for frustration and escalate if needed
   */
  async checkFrustration(sessionId: string): Promise<boolean> {
    const config = this.activeSessions.get(sessionId);
    if (!config) {
      return false;
    }

    const recent = await conversationService.getRecentMessages(sessionId, 10);
    const { frustrated } = await escalationService.detectFrustration(recent);

    if (frustrated) {
      const summary = await conversationService.getSummary(sessionId);
      const lastMessages = recent.map(m => `${m.role}: ${m.content}`);

      await escalationService.trigger({
        sessionId,
        tenantId: config.tenantId,
        trigger: 'frustration_signal',
        reason: 'User frustration detected in conversation',
        conversationSummary: summary,
        lastMessages,
      }, config.escalation);

      await sessionService.markEscalated(sessionId);

      return true;
    }

    return false;
  }

  /**
   * End session
   */
  async endSession(sessionId: string, resolved = false): Promise<void> {
    // Persist conversation
    await conversationService.persistConversation(sessionId);

    // End session
    await sessionService.end(sessionId, resolved);

    // Clean up
    this.activeSessions.delete(sessionId);

    logger.info('Voice agent session ended', { sessionId, resolved });
  }

  /**
   * Get active sessions
   */
  getActiveSessions(): string[] {
    return Array.from(this.activeSessions.keys());
  }

  /**
   * Check if session is active
   */
  isSessionActive(sessionId: string): boolean {
    return this.activeSessions.has(sessionId);
  }

  /**
   * Get session config
   */
  getSessionConfig(sessionId: string): VoiceAgentConfig | undefined {
    return this.activeSessions.get(sessionId);
  }
}

// Export singleton instance
export const orchestrationService = new OrchestrationService();
