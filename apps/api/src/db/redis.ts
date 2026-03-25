/**
 * Redis Connection Manager
 * For session caching and rate limiting
 */

import { createClient, RedisClientType } from 'redis';

let client: RedisClientType | null = null;

interface RedisConfig {
  url?: string;
  socket?: {
    host?: string;
    port?: number;
  };
  password?: string;
  database?: number;
}

/**
 * Initialize Redis connection
 */
export async function initializeRedis(config: RedisConfig = {}): Promise<RedisClientType> {
  if (client) {
    return client;
  }

  client = createClient({
    url: config.url,
    socket: config.socket,
    password: config.password,
    database: config.database ?? 0,
  });

  client.on('error', (err) => {
    console.error('Redis client error:', err);
  });

  client.on('connect', () => {
    console.log('Redis client connected');
  });

  client.on('disconnect', () => {
    console.log('Redis client disconnected');
  });

  await client.connect();
  return client;
}

/**
 * Get Redis client
 */
export function getRedisClient(): RedisClientType {
  if (!client) {
    throw new Error('Redis not initialized. Call initializeRedis() first.');
  }
  return client;
}

/**
 * Set a key with expiration
 */
export async function set(
  key: string,
  value: string,
  ttlSeconds?: number
): Promise<void> {
  const redis = getRedisClient();
  if (ttlSeconds) {
    await redis.setEx(key, ttlSeconds, value);
  } else {
    await redis.set(key, value);
  }
}

/**
 * Get a value by key
 */
export async function get(key: string): Promise<string | null> {
  const redis = getRedisClient();
  return await redis.get(key);
}

/**
 * Delete a key
 */
export async function del(key: string): Promise<number> {
  const redis = getRedisClient();
  return await redis.del(key);
}

/**
 * Delete keys matching a pattern
 */
export async function delPattern(pattern: string): Promise<number> {
  const redis = getRedisClient();
  const keys = await redis.keys(pattern);
  if (keys.length === 0) return 0;
  return await redis.del(keys);
}

/**
 * Check if key exists
 */
export async function exists(key: string): Promise<boolean> {
  const redis = getRedisClient();
  const result = await redis.exists(key);
  return result === 1;
}

/**
 * Increment a counter
 */
export async function incr(key: string): Promise<number> {
  const redis = getRedisClient();
  return await redis.incr(key);
}

/**
 * Increment with expiration
 */
export async function incrExpire(
  key: string,
  ttlSeconds: number
): Promise<number> {
  const redis = getRedisClient();
  const value = await redis.incr(key);
  if (value === 1) {
    await redis.expire(key, ttlSeconds);
  }
  return value;
}

/**
 * Set JSON value
 */
export async function setJSON(key: string, value: any, ttlSeconds?: number): Promise<void> {
  const redis = getRedisClient();
  const serialized = JSON.stringify(value);
  if (ttlSeconds) {
    await redis.setEx(key, ttlSeconds, serialized);
  } else {
    await redis.set(key, serialized);
  }
}

/**
 * Get JSON value
 */
export async function getJSON<T = any>(key: string): Promise<T | null> {
  const redis = getRedisClient();
  const value = await redis.get(key);
  if (!value) return null;
  return JSON.parse(value) as T;
}

/**
 * Set multiple fields in a hash
 */
export async function hSet(key: string, fields: Record<string, string>): Promise<number> {
  const redis = getRedisClient();
  return await redis.hSet(key, fields);
}

/**
 * Get all fields from a hash
 */
export async function hGetAll(key: string): Promise<Record<string, string>> {
  const redis = getRedisClient();
  return await redis.hGetAll(key);
}

/**
 * Get a specific field from a hash
 */
export async function hGet(key: string, field: string): Promise<string | null> {
  const redis = getRedisClient();
  return await redis.hGet(key, field);
}

/**
 * Delete field from a hash
 */
export async function hDel(key: string, field: string): Promise<number> {
  const redis = getRedisClient();
  return await redis.hDel(key, field);
}

/**
 * Add to sorted set
 */
export async function zAdd(
  key: string,
  score: number,
  member: string
): Promise<number> {
  const redis = getRedisClient();
  return await redis.zAdd(key, { score, value: member });
}

/**
 * Get range from sorted set by score
 */
export async function zRangeByScore(
  key: string,
  min: number,
  max: number
): Promise<string[]> {
  const redis = getRedisClient();
  return await redis.zRangeByScore(key, min, max);
}

/**
 * Remove from sorted set
 */
export async function zRem(key: string, member: string): Promise<number> {
  const redis = getRedisClient();
  return await redis.zRem(key, member);
}

/**
 * Close Redis connection
 */
export async function closeRedis(): Promise<void> {
  if (client) {
    await client.quit();
    client = null;
  }
}

/**
 * Health check for Redis
 */
export async function healthCheck(): Promise<boolean> {
  try {
    const redis = getRedisClient();
    const result = await redis.ping();
    return result === 'PONG';
  } catch {
    return false;
  }
}
