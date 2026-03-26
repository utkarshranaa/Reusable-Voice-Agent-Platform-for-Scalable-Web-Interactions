/**
 * Knowledge Document Model
 * Represents a document in the knowledge base for RAG
 */

export type SourceFormat = 'pdf' | 'md' | 'txt';

export interface KnowledgeDocument {
  id: string;
  tenant_id: string;
  title: string;
  content: string;
  embedding?: number[];
  source_format: SourceFormat;
  chunk_count?: number;
  created_at: Date;
  updated_at: Date;
  metadata?: Record<string, any>;
}

export interface CreateKnowledgeInput {
  tenant_id: string;
  title: string;
  content: string;
  source_format: SourceFormat;
  metadata?: Record<string, any>;
}

export interface UpdateKnowledgeInput {
  title?: string;
  content?: string;
  metadata?: Record<string, any>;
}

export interface DocumentChunk {
  id: string;
  document_id: string;
  chunk_index: number;
  content: string;
  embedding: number[];
  created_at: Date;
}

export interface SearchResult {
  document_id: string;
  title: string;
  content: string;
  chunk_index: number;
  chunk_content: string;
  similarity: number;
}
