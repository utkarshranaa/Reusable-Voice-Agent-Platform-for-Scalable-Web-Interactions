/**
 * CORS Middleware Configuration
 */

import { Request, Response, NextFunction } from 'express';
import { appConfig } from '../config/index.js';

export function corsHandler(req: Request, res: Response, next: NextFunction): void {
  const origin = req.headers.origin;

  // Set CORS headers
  if (typeof appConfig.corsOrigin === 'string' && appConfig.corsOrigin === '*') {
    res.setHeader('Access-Control-Allow-Origin', '*');
  } else if (Array.isArray(appConfig.corsOrigin)) {
    if (origin && appConfig.corsOrigin.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
    }
  } else if (typeof appConfig.corsOrigin === 'string' && origin === appConfig.corsOrigin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Request-ID');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Max-Age', '86400');

  // Handle preflight requests
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  next();
}
