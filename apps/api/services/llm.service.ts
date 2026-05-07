/**
 * LLM Service - Claude Integration
 * Anthropic Claude API wrapper with streaming and retry logic
 */

import Anthropic from '@anthropic-ai/sdk';
import { appConfig } from '../config/index.js';
import { logger } from '../utils/logger.js';
import { ServiceError } from '../utils/errors.js';

export interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface LLMResponse {
  content: string;
  stopReason: string;
  usage: {
    inputTokens: number;
    outputTokens: number;
  };
}

export interface StreamCallback {
  onContent: (content: string) => void;
  onEnd: () => void;
  onError: (error: Error) => void;
}

export interface LLMConfig {
  model: string;
  maxTokens: number;
  temperature: number;
  topP: number;
  stopSequences: string[];
}

const DEFAULT_CONFIG: LLMConfig = {
  model: 'claude-3-5-sonnet-20241022',
  maxTokens: 4096,
  temperature: 0.7,
  topP: 0.9,
  stopSequences: [],
};

export class LLMService {
  private client: Anthropic;

  constructor() {
    this.client = new Anthropic({
      apiKey: appConfig.anthropicApiKey,
    });
  }

  /**
   * Generate completion (non-streaming)
   */
  async generate(
    messages: Message[],
    config: Partial<LLMConfig> = {}
  ): Promise<LLMResponse> {
    const finalConfig = { ...DEFAULT_CONFIG, ...config };

    logger.info('Generating LLM completion', {
      model: finalConfig.model,
      messagesCount: messages.length,
    });

    try {
      const response = await this.withRetry(async () => {
        return await this.client.messages.create({
          model: finalConfig.model,
          max_tokens: finalConfig.maxTokens,
          temperature: finalConfig.temperature,
          top_p: finalConfig.topP,
          stop_sequences: finalConfig.stopSequences,
          messages: messages.filter(m => m.role !== 'system'),
          system: messages.find(m => m.role === 'system')?.content,
        } as any);
      });

      const content = response.content[0]?.type === 'text'
        ? response.content[0].text
        : '';

      return {
        content,
        stopReason: response.stop_reason,
        usage: {
          inputTokens: response.usage.input_tokens,
          outputTokens: response.usage.output_tokens,
        },
      };
    } catch (error) {
      logger.error('LLM generation failed', { error });
      throw new ServiceError('Claude', 'LLM generation failed', error);
    }
  }

  /**
   * Generate completion with streaming
   */
  async generateStream(
    messages: Message[],
    callbacks: StreamCallback,
    config: Partial<LLMConfig> = {}
  ): Promise<void> {
    const finalConfig = { ...DEFAULT_CONFIG, ...config };

    logger.info('Generating LLM stream', {
      model: finalConfig.model,
      messagesCount: messages.length,
    });

    try {
      const stream = await this.withRetry(async () => {
        return await this.client.messages.create({
          model: finalConfig.model,
          max_tokens: finalConfig.maxTokens,
          temperature: finalConfig.temperature,
          top_p: finalConfig.topP,
          stop_sequences: finalConfig.stopSequences,
          messages: messages.filter(m => m.role !== 'system'),
          system: messages.find(m => m.role === 'system')?.content,
          stream: true,
        } as any);
      });

      for await (const event of stream) {
        switch (event.type) {
          case 'content_block_delta':
            if (event.delta.type === 'text_delta') {
              callbacks.onContent(event.delta.text);
            }
            break;

          case 'message_stop':
            callbacks.onEnd();
            break;

          case 'error':
            callbacks.onError(new Error(event.error.message));
            return;

          default:
            break;
        }
      }
    } catch (error) {
      logger.error('LLM stream failed', { error });
      callbacks.onError(new ServiceError('Claude', 'Streaming failed', error));
    }
  }

  /**
   * Retry logic with exponential backoff
   */
  private async withRetry<T>(
    fn: () => Promise<T>,
    maxRetries = 3,
    baseDelay = 1000
  ): Promise<T> {
    let lastError: Error;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error as Error;

        // Don't retry on certain errors
        if (error instanceof Anthropic.AuthenticationError) {
          throw error;
        }

        if (attempt < maxRetries - 1) {
          const delay = baseDelay * Math.pow(2, attempt);
          logger.warn(`LLM request failed, retrying in ${delay}ms`, {
            attempt: attempt + 1,
            maxRetries,
            error: lastError.message,
          });
          await this.sleep(delay);
        }
      }
    }

    throw lastError!;
  }

  /**
   * Sleep utility
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Count tokens in a message
   */
  countTokens(text: string): number {
    // Rough estimation: ~4 chars per token for English
    return Math.ceil(text.length / 4);
  }

  /**
   * Build system prompt with persona and context
   */
  buildSystemPrompt(persona: string, context?: string): string {
    let prompt = `You are ${persona}.`;

    if (context) {
      prompt += `\n\nContext from knowledge base:\n${context}`;
    }

    prompt += `\n\nGuidelines:
- Be concise and helpful
- If you don't know something, say so
- For voice conversations, use natural, conversational language
- Keep responses relatively brief for voice interactions`;

    return prompt;
  }

  /**
   * Format messages for Claude API
   */
  formatMessages(messages: Message[]): Message[] {
    return messages.map(m => ({
      role: m.role,
      content: m.content,
    }));
  }

  /**
   * Truncate messages to fit within token limit
   */
  truncateMessages(messages: Message[], maxTokens: number = 100000): Message[] {
    let totalTokens = 0;
    const result: Message[] = [];

    // Start from the end (most recent)
    for (let i = messages.length - 1; i >= 0; i--) {
      const tokens = this.countTokens(messages[i].content);
      if (totalTokens + tokens > maxTokens) {
        break;
      }
      result.unshift(messages[i]);
      totalTokens += tokens;
    }

    return result;
  }

  /**
   * Get conversation summary
   */
  summarizeConversation(messages: Message[]): string {
    if (messages.length === 0) return '';

    const lastFew = messages.slice(-6);
    return lastFew
      .map(m => `${m.role}: ${m.content.substring(0, 100)}...`)
      .join('\n');
  }

  /**
   * Extract intent from user message
   */
  async extractIntent(message: string, context?: string): Promise<{
    intent: string;
    confidence: number;
  }> {
    const prompt = this.buildSystemPrompt('a helpful assistant that identifies user intents', context);

    try {
      const response = await this.generate([
        { role: 'system', content: prompt },
        {
          role: 'user',
          content: `Identify the primary intent of this message. Respond with just the intent name and a confidence score (0-1) in JSON format: {"intent": "...", "confidence": ...}\n\nMessage: "${message}"`,
        },
      ]);

      const result = JSON.parse(response.content);
      return {
        intent: result.intent || 'unknown',
        confidence: result.confidence || 0.5,
      };
    } catch (error) {
      logger.error('Intent extraction failed', { error });
      return { intent: 'unknown', confidence: 0 };
    }
  }
}

// Export singleton instance
export const llmService = new LLMService();
