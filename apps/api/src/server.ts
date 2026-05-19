/**
 * Express Server Setup
 */

import express from 'express';
import helmet from 'helmet';
import { logger } from './utils/logger.js';
import { healthCheck } from './db/connection.js';
import { healthCheck as redisHealthCheck } from './db/redis.js';
import {
  errorHandler,
  notFoundHandler,
  requestIdHandler,
  corsHandler,
} from './middleware/index.js';
import authRoutes from '../routes/auth.routes.js';
import sessionRoutes from '../routes/sessions.routes.js';
import knowledgeRoutes from '../routes/knowledge.routes.js';
import analyticsRoutes from '../routes/analytics.routes.js';

export function createApp(): express.Application {
  const app = express();

  // Security middleware
  app.use(helmet());

  // CORS handling
  app.use(corsHandler);

  // Body parsing
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // Request ID
  app.use(requestIdHandler);

  // Request logging
  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      const duration = Date.now() - start;
      logger.info('Request completed', {
        requestId: req.id,
        method: req.method,
        path: req.path,
        status: res.statusCode,
        duration,
      });
    });
    next();
  });

  // Health check endpoint
  app.get('/health', async (req, res) => {
    try {
      const dbHealthy = await healthCheck();
      const redisHealthy = await redisHealthCheck();

      const status = dbHealthy && redisHealthy ? 'healthy' : 'degraded';

      res.status(status === 'healthy' ? 200 : 503).json({
        status,
        timestamp: new Date().toISOString(),
        checks: {
          database: dbHealthy ? 'up' : 'down',
          redis: redisHealthy ? 'up' : 'down',
        },
      });
    } catch (error) {
      res.status(503).json({
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  // API routes
  app.get('/api/v1', (req, res) => {
    res.json({
      name: 'Voice Agent API',
      version: '1.0.0',
      status: 'operational',
    });
  });

  // Auth routes
  app.use('/api/v1/auth', authRoutes);

  // Session routes
  app.use('/api/v1/sessions', sessionRoutes);

  // Knowledge base routes
  app.use('/api/v1/knowledge', knowledgeRoutes);

  // Analytics routes
  app.use('/api/v1/analytics', analyticsRoutes);

  // 404 handler
  app.use(notFoundHandler);

  // Error handler (must be last)
  app.use(errorHandler);

  return app;
}

export async function startServer(port: number): Promise<void> {
  const app = createApp();

  return new Promise((resolve) => {
    const server = app.listen(port, () => {
      logger.info(`Server listening on port ${port}`);
      resolve();
    });

    // Graceful shutdown
    process.on('SIGTERM', () => {
      logger.info('SIGTERM received, shutting down gracefully');
      server.close(() => {
        logger.info('Server closed');
        process.exit(0);
      });
    });

    process.on('SIGINT', () => {
      logger.info('SIGINT received, shutting down gracefully');
      server.close(() => {
        logger.info('Server closed');
        process.exit(0);
      });
    });
  });
}
