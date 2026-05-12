/**
 * Embeddings Service - OpenAI
 * Generate embeddings for RAG vector search
 */

import OpenAI from 'openai';
import { appConfig } from '../config/index.js';
import { logger } from '../utils/logger.js';
import { ServiceError } from '../utils/errors.js';

export interface EmbeddingResult {
  embedding: number[];
  model: string;
  tokens: number;
}

export class EmbeddingsService {
  private client: OpenAI;
  private model = 'text-embedding-3-small';

  constructor() {
    this.client = new OpenAI({
      apiKey: appConfig.openaiApiKey,
    });
  }

  /**
   * Generate embedding for a single text
   */
  async embed(text: string): Promise<number[]> {
    try {
      const response = await this.client.embeddings.create({
        model: this.model,
        input: text,
      });

      return response.data[0].embedding;
    } catch (error) {
      logger.error('Embedding generation failed', { error });
      throw new ServiceError('OpenAI', 'Failed to generate embedding', error);
    }
  }

  /**
   * Generate embeddings for multiple texts
   */
  async embedBatch(texts: string[]): Promise<number[][]> {
    try {
      const response = await this.client.embeddings.create({
        model: this.model,
        input: texts,
      });

      return response.data.map(d => d.embedding);
    } catch (error) {
      logger.error('Batch embedding generation failed', { error });
      throw new ServiceError('OpenAI', 'Failed to generate embeddings', error);
    }
  }

  /**
   * Calculate cosine similarity between two embeddings
   */
  cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) {
      throw new Error('Embeddings must have the same length');
    }

    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < a.length; i++) {
      dotProduct += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }

    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  }

  /**
   * Find most similar embeddings
   */
  findSimilar(
    query: number[],
    candidates: Array<{ embedding: number[]; [key: string]: any }>,
    topK = 5
  ): Array<{ item: any; similarity: number }> {
    const similarities = candidates.map(candidate => ({
      item: candidate,
      similarity: this.cosineSimilarity(query, candidate.embedding),
    }));

    similarities.sort((a, b) => b.similarity - a.similarity);
    return similarities.slice(0, topK);
  }

  /**
   * Count tokens in text (approximate)
   */
  countTokens(text: string): number {
    // Rough estimation for OpenAI embeddings
    return Math.ceil(text.length / 4);
  }
}

// Export singleton instance
export const embeddingsService = new EmbeddingsService();
