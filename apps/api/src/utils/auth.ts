/**
 * JWT Authentication Utilities
 */

import jwt from 'jsonwebtoken';
import { randomBytes, createHash, timingSafeEqual } from 'crypto';
import { appConfig } from '../config/index.js';

export interface JwtPayload {
  tenantId: string;
  sessionId?: string;
  type: 'tenant' | 'session';
  iat?: number;
  exp?: number;
}

export interface TokenPair {
  accessToken: string;
  expiresAt: Date;
}

/**
 * Generate a JWT access token
 */
export function generateAccessToken(payload: Omit<JwtPayload, 'iat' | 'exp'>): string {
  return jwt.sign(payload, appConfig.jwtSecret, {
    expiresIn: appConfig.jwtExpiry,
  });
}

/**
 * Verify and decode a JWT token
 */
export function verifyAccessToken(token: string): JwtPayload {
  try {
    return jwt.verify(token, appConfig.jwtSecret) as JwtPayload;
  } catch (error) {
    throw new Error('Invalid or expired token');
  }
}

/**
 * Decode a JWT without verification (for debugging)
 */
export function decodeToken(token: string): JwtPayload | null {
  try {
    return jwt.decode(token) as JwtPayload;
  } catch {
    return null;
  }
}

/**
 * Generate a secure API key
 */
export function generateApiKey(): string {
  const prefix = 'va_';
  const key = randomBytes(24).toString('base64url');
  return `${prefix}${key}`;
}

/**
 * Hash an API key using SHA-256
 */
export function hashApiKey(apiKey: string): string {
  return createHash('sha256').update(apiKey).digest('hex');
}

/**
 * Verify an API key against a hash using constant-time comparison
 */
export function verifyApiKey(apiKey: string, hash: string): boolean {
  const keyHash = hashApiKey(apiKey);
  return timingSafeEqual(Buffer.from(keyHash), Buffer.from(hash));
}

/**
 * Generate a session token for WebSocket connections
 */
export function generateSessionToken(tenantId: string, sessionId: string): string {
  return generateAccessToken({
    tenantId,
    sessionId,
    type: 'session',
  });
}

/**
 * Extract token from Authorization header
 */
export function extractToken(authHeader: string | undefined): string | null {
  if (!authHeader) return null;

  const parts = authHeader.split(' ');
  if (parts.length !== 2) return null;

  const [scheme, token] = parts;
  if (scheme.toLowerCase() !== 'bearer') return null;

  return token;
}

/**
 * Calculate token expiry date
 */
export function getTokenExpiresAt(token: string): Date {
  const decoded = decodeToken(token);
  if (!decoded || !decoded.exp) {
    const defaultExpiry = Math.floor(Date.now() / 1000) + appConfig.jwtExpiry;
    return new Date(defaultExpiry * 1000);
  }
  return new Date(decoded.exp * 1000);
}
