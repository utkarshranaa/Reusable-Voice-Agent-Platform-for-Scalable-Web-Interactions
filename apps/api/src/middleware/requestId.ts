/**
 * Request ID Middleware
 * Generates unique request IDs for tracing
 */

import { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';

declare module 'express' {
  interface Request {
    id: string;
  }
}

export function requestIdHandler(req: Request, res: Response, next: NextFunction): void {
  req.id = req.headers['x-request-id'] as string || randomUUID();
  res.setHeader('X-Request-ID', req.id);
  next();
}
