/**
 * Application Configuration
 */

import { config } from 'dotenv';

// Load environment variables
config();

interface Config {
  // Server
  port: number;
  nodeEnv: string;

  // JWT
  jwtSecret: string;
  jwtExpiry: number;

  // Database
  databaseUrl: string;
  redisUrl: string;

  // Voice Services
  deepgramApiKey: string;
  elevenlabsApiKey: string;

  // LLM
  anthropicApiKey: string;

  // Embeddings
  openaiApiKey: string;

  // Escalation
  defaultWebhookUrl: string;

  // CORS
  corsOrigin: string | string[];
}

function getEnvVar(name: string, defaultValue?: string): string {
  const value = process.env[name];
  if (value === undefined) {
    if (defaultValue !== undefined) {
      return defaultValue;
    }
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function getEnvNumber(name: string, defaultValue: number): number {
  const value = process.env[name];
  if (value === undefined) return defaultValue;
  const num = parseInt(value, 10);
  if (isNaN(num)) {
    throw new Error(`Environment variable ${name} must be a number`);
  }
  return num;
}

export const appConfig: Config = {
  // Server
  port: getEnvNumber('PORT', 3000),
  nodeEnv: getEnvVar('NODE_ENV', 'development'),

  // JWT
  jwtSecret: getEnvVar('JWT_SECRET'),
  jwtExpiry: getEnvNumber('JWT_EXPIRY', 3600),

  // Database
  databaseUrl: getEnvVar('DATABASE_URL'),
  redisUrl: getEnvVar('REDIS_URL', 'redis://localhost:6379'),

  // Voice Services
  deepgramApiKey: getEnvVar('DEEPGRAM_API_KEY'),
  elevenlabsApiKey: getEnvVar('ELEVENLABS_API_KEY'),

  // LLM
  anthropicApiKey: getEnvVar('ANTHROPIC_API_KEY'),

  // Embeddings
  openaiApiKey: getEnvVar('OPENAI_API_KEY'),

  // Escalation
  defaultWebhookUrl: getEnvVar('DEFAULT_WEBHOOK_URL', ''),

  // CORS
  corsOrigin: getEnvVar('CORS_ORIGIN', '*'),
};

export default appConfig;
