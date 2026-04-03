/**
 * Voice Agent Platform - Backend API
 * Main entry point
 */

import { logger } from './utils/logger.js';
import { initializeDatabase, closeDatabase } from './db/connection.js';
import { initializeRedis, closeRedis } from './db/redis.js';
import { startServer } from './server.js';
import { appConfig } from './config/index.js';

async function main(): Promise<void> {
  try {
    logger.info('Starting Voice Agent API...');

    // Initialize database
    logger.info('Initializing database connection...');
    await initializeDatabase({ connectionString: appConfig.databaseUrl });

    // Initialize Redis
    logger.info('Initializing Redis connection...');
    await initializeRedis({ url: appConfig.redisUrl });

    // Start server
    await startServer(appConfig.port);
  } catch (error) {
    logger.error('Failed to start server', error);
    process.exit(1);
  }
}

// Handle cleanup on exit
process.on('beforeExit', async () => {
  logger.info('Cleaning up connections...');
  await closeDatabase();
  await closeRedis();
});

main();
