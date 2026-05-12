/**
 * RAG (Retrieval-Augmented Generation) Service
 * Document chunking, embedding generation, and vector search
 */

import { query } from '../db/connection.js';
import { embeddingsService } from './embeddings.service.js';
import { logger } from '../utils/logger.js';
import { readFileSync } from 'fs';
import { extract } from 'pdf-parse';
import { marked } from 'marked';

export interface DocumentChunk {
  id: string;
  documentId: string;
  chunkIndex: number;
  content: string;
  embedding: number[];
}

export interface SearchResult {
  documentId: string;
  title: string;
  content: string;
  chunkIndex: number;
  chunkContent: string;
  similarity: number;
}

export interface IngestResult {
  documentId: string;
  chunksProcessed: number;
  error?: string;
}

const CHUNK_SIZE = 500; // tokens
const CHUNK_OVERLAP = 50; // tokens
const TOP_K_RESULTS = 5;

export class RAGService {
  /**
   * Chunk document into smaller pieces
   */
  private chunkDocument(content: string): string[] {
    // Simple word-based chunking
    const words = content.split(/\s+/);
    const chunks: string[] = [];
    let start = 0;

    while (start < words.length) {
      const end = Math.min(start + CHUNK_SIZE, words.length);
      const chunk = words.slice(start, end).join(' ');
      chunks.push(chunk);
      start = end - CHUNK_OVERLAP;
    }

    return chunks;
  }

  /**
   * Parse document based on format
   */
  private async parseDocument(
    content: string,
    format: 'pdf' | 'md' | 'txt'
  ): Promise<string> {
    switch (format) {
      case 'md':
        // Convert Markdown to plain text
        return marked.parse(content).replace(/<[^>]*>/g, '');

      case 'pdf':
        // For PDF, content should be buffer
        // For now, return as-is (actual PDF parsing would need additional handling)
        return content;

      case 'txt':
      default:
        return content;
    }
  }

  /**
   * Ingest a document into the knowledge base
   */
  async ingestDocument(
    tenantId: string,
    title: string,
    content: string,
    format: 'pdf' | 'md' | 'txt',
    metadata?: Record<string, any>
  ): Promise<IngestResult> {
    try {
      // Parse document
      const parsedContent = await this.parseDocument(content, format);

      // Create document record
      const docResult = await query(
        `INSERT INTO knowledge_documents (tenant_id, title, content, source_format, metadata)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [tenantId, title, parsedContent, format, metadata]
      );

      const documentId = docResult.rows[0].id;

      // Chunk the document
      const chunks = this.chunkDocument(parsedContent);

      // Generate embeddings for each chunk
      const embeddings = await embeddingsService.embedBatch(chunks);

      // Store chunks with embeddings
      for (let i = 0; i < chunks.length; i++) {
        await query(
          `INSERT INTO document_chunks (document_id, chunk_index, content, embedding)
           VALUES ($1, $2, $3, $4)`,
          [documentId, i, chunks[i], JSON.stringify(embeddings[i])]
        );
      }

      // Update chunk count
      await query(
        `UPDATE knowledge_documents SET chunk_count = $1 WHERE id = $2`,
        [chunks.length, documentId]
      );

      logger.info('Document ingested', {
        documentId,
        tenantId,
        chunksProcessed: chunks.length,
      });

      return {
        documentId,
        chunksProcessed: chunks.length,
      };
    } catch (error) {
      logger.error('Document ingestion failed', { error });
      return {
        documentId: '',
        chunksProcessed: 0,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Search for relevant documents
   */
  async search(
    tenantId: string,
    query: string,
    topK: number = TOP_K_RESULTS
  ): Promise<SearchResult[]> {
    try {
      // Generate embedding for query
      const queryEmbedding = await embeddingsService.embed(query);

      // Perform vector similarity search
      const result = await this.vectorSearch(tenantId, queryEmbedding, topK);

      return result;
    } catch (error) {
      logger.error('RAG search failed', { error });
      return [];
    }
  }

  /**
   * Vector similarity search using pgvector
   */
  private async vectorSearch(
    tenantId: string,
    embedding: number[],
    topK: number
  ): Promise<SearchResult[]> {
    const embeddingString = JSON.stringify(embedding);

    const result = await query(
      `SELECT
        dc.document_id,
        kd.title,
        dc.content as chunk_content,
        dc.chunk_index,
        1 - (dc.embedding <=> $3::vector) as similarity
       FROM document_chunks dc
       JOIN knowledge_documents kd ON dc.document_id = kd.id
       WHERE kd.tenant_id = $1
       ORDER BY dc.embedding <=> $3::vector
       LIMIT $2`,
      [tenantId, topK, `[${embedding.slice(1, -1)}]`]
    );

    return result.rows.map(row => ({
      documentId: row.document_id,
      title: row.title,
      content: row.chunk_content,
      chunkIndex: row.chunk_index,
      chunkContent: row.chunk_content,
      similarity: parseFloat(row.similarity),
    }));
  }

  /**
   * Build context from search results
   */
  buildContext(results: SearchResult[]): string {
    if (results.length === 0) {
      return '';
    }

    const contextParts = results.map((result, i) => {
      return `[${i + 1}] ${result.title} (relevance: ${result.similarity.toFixed(2)})\n${result.chunkContent}`;
    });

    return contextParts.join('\n\n');
  }

  /**
   * Delete a document and its chunks
   */
  async deleteDocument(documentId: string): Promise<void> {
    await query('DELETE FROM document_chunks WHERE document_id = $1', [documentId]);
    await query('DELETE FROM knowledge_documents WHERE id = $1', [documentId]);

    logger.info('Document deleted', { documentId });
  }

  /**
   * List documents for a tenant
   */
  async listDocuments(tenantId: string): Promise<Array<any>> {
    const result = await query(
      `SELECT id, title, source_format, chunk_count, created_at
       FROM knowledge_documents
       WHERE tenant_id = $1
       ORDER BY created_at DESC`,
      [tenantId]
    );

    return result.rows;
  }

  /**
   * Get document by ID
   */
  async getDocument(documentId: string): Promise<any> {
    const result = await query(
      `SELECT * FROM knowledge_documents WHERE id = $1`,
      [documentId]
    );

    return result.rows[0] || null;
  }

  /**
   * Update document
   */
  async updateDocument(
    documentId: string,
    updates: {
      title?: string;
      content?: string;
      metadata?: Record<string, any>;
    }
  ): Promise<void> {
    const fields: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (updates.title !== undefined) {
      fields.push(`title = $${paramIndex++}`);
      values.push(updates.title);
    }

    if (updates.content !== undefined) {
      fields.push(`content = $${paramIndex++}`);
      values.push(updates.content);
    }

    if (updates.metadata !== undefined) {
      fields.push(`metadata = $${paramIndex++}`);
      values.push(updates.metadata);
    }

    if (fields.length === 0) {
      return;
    }

    values.push(documentId);

    await query(
      `UPDATE knowledge_documents SET ${fields.join(', ')}, updated_at = NOW() WHERE id = $${paramIndex}`,
      values
    );

    logger.info('Document updated', { documentId });
  }

  /**
   * Re-index document (regenerate embeddings)
   */
  async reindexDocument(documentId: string): Promise<void> {
    const doc = await this.getDocument(documentId);
    if (!doc) {
      throw new Error(`Document not found: ${documentId}`);
    }

    // Delete existing chunks
    await query('DELETE FROM document_chunks WHERE document_id = $1', [documentId]);

    // Re-ingest
    await this.ingestDocument(
      doc.tenant_id,
      doc.title,
      doc.content,
      doc.source_format,
      doc.metadata
    );

    logger.info('Document re-indexed', { documentId });
  }
}

// Export singleton instance
export const ragService = new RAGService();
