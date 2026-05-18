/**
 * Knowledge Base Routes
 */

import { Router } from 'express';
import { z } from 'zod';
import { validateBody, validateParams, asyncHandler } from '../middleware/index.js';
import { apiKeyAuth, requireTenant } from '../middleware/auth.js';
import { rateLimitUpload } from '../middleware/rateLimit.js';
import * as ragService from '../services/rag.service.js';
import { NotFoundError } from '../utils/errors.js';

const router = Router();

// Validation schemas
const uploadDocSchema = z.object({
  title: z.string().min(1).max(500),
  content: z.string().min(1),
  format: z.enum(['pdf', 'md', 'txt']),
  metadata: z.record(z.any()).optional(),
});

const updateDocSchema = z.object({
  title: z.string().min(1).max(500).optional(),
  content: z.string().min(1).optional(),
  metadata: z.record(z.any()).optional(),
});

/**
 * POST /knowledge
 * Upload a document to the knowledge base
 */
router.post(
  '/',
  apiKeyAuth,
  requireTenant,
  rateLimitUpload,
  validateBody(uploadDocSchema),
  asyncHandler(async (req, res) => {
    const { title, content, format, metadata } = req.body;
    const tenantId = req.tenant!.id;

    const result = await ragService.ingestDocument(
      tenantId,
      title,
      content,
      format,
      metadata
    );

    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }

    res.status(201).json({
      document_id: result.documentId,
      chunks_processed: result.chunksProcessed,
    });
  })
);

/**
 * GET /knowledge
 * List all documents for the tenant
 */
router.get(
  '/',
  apiKeyAuth,
  requireTenant,
  asyncHandler(async (req, res) => {
    const tenantId = req.tenant!.id;
    const documents = await ragService.listDocuments(tenantId);

    res.json({
      documents,
      count: documents.length,
    });
  })
);

/**
 * GET /knowledge/search
 * Search the knowledge base
 */
router.get(
  '/search',
  apiKeyAuth,
  requireTenant,
  asyncHandler(async (req, res) => {
    const tenantId = req.tenant!.id;
    const query = req.query.q as string;
    const topK = parseInt(req.query.topK as string) || 5;

    if (!query) {
      res.status(400).json({ error: 'Query parameter "q" is required' });
      return;
    }

    const results = await ragService.search(tenantId, query, topK);

    res.json({
      results,
      count: results.length,
    });
  })
);

/**
 * GET /knowledge/:id
 * Get a specific document
 */
router.get(
  '/:id',
  apiKeyAuth,
  requireTenant,
  validateParams(z.object({ id: z.string().uuid() })),
  asyncHandler(async (req, res) => {
    const document = await ragService.getDocument(req.params.id);

    if (!document) {
      throw new NotFoundError('Document', req.params.id);
    }

    // Verify tenant owns the document
    if (document.tenant_id !== req.tenant!.id) {
      throw new NotFoundError('Document', req.params.id);
    }

    res.json(document);
  })
);

/**
 * PUT /knowledge/:id
 * Update a document
 */
router.put(
  '/:id',
  apiKeyAuth,
  requireTenant,
  validateParams(z.object({ id: z.string().uuid() })),
  validateBody(updateDocSchema),
  asyncHandler(async (req, res) => {
    const document = await ragService.getDocument(req.params.id);

    if (!document || document.tenant_id !== req.tenant!.id) {
      throw new NotFoundError('Document', req.params.id);
    }

    await ragService.updateDocument(req.params.id, req.body);

    res.json({ success: true });
  })
);

/**
 * DELETE /knowledge/:id
 * Delete a document
 */
router.delete(
  '/:id',
  apiKeyAuth,
  requireTenant,
  validateParams(z.object({ id: z.string().uuid() })),
  asyncHandler(async (req, res) => {
    const document = await ragService.getDocument(req.params.id);

    if (!document || document.tenant_id !== req.tenant!.id) {
      throw new NotFoundError('Document', req.params.id);
    }

    await ragService.deleteDocument(req.params.id);

    res.status(204).end();
  })
);

/**
 * POST /knowledge/:id/reindex
 * Re-index a document (regenerate embeddings)
 */
router.post(
  '/:id/reindex',
  apiKeyAuth,
  requireTenant,
  validateParams(z.object({ id: z.string().uuid() })),
  asyncHandler(async (req, res) => {
    const document = await ragService.getDocument(req.params.id);

    if (!document || document.tenant_id !== req.tenant!.id) {
      throw new NotFoundError('Document', req.params.id);
    }

    await ragService.reindexDocument(req.params.id);

    res.json({ success: true });
  })
);

export default router;
