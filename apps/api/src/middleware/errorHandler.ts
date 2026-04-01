/**
 * Error Handling Middleware
 */

import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger.js';
import { AppError } from '../utils/errors.js';

interface ErrorResponse {
  error: {
    message: string;
    code?: string;
    details?: any;
    requestId?: string;
  };
}

/**
 * Global error handler middleware
 */
export function errorHandler(
  err: Error | AppError,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const requestId = req.id || 'unknown';

  // Log the error
  logger.error('Request error', {
    requestId,
    path: req.path,
    method: req.method,
    error: err.message,
    stack: err.stack,
  });

  // Handle known application errors
  if (err instanceof AppError) {
    const response: ErrorResponse = {
      error: {
        message: err.message,
        code: err.code,
        requestId,
      },
    };

    if (err.details) {
      response.error.details = err.details;
    }

    res.status(err.statusCode).json(response);
    return;
  }

  // Handle unknown errors
  const isDevelopment = process.env.NODE_ENV === 'development';

  const response: ErrorResponse = {
    error: {
      message: isDevelopment ? err.message : 'An unexpected error occurred',
      requestId,
    },
  };

  if (isDevelopment && err.stack) {
    response.error.details = {
      stack: err.stack.split('\n'),
    };
  }

  res.status(500).json(response);
}

/**
 * 404 Not Found handler
 */
export function notFoundHandler(req: Request, res: Response): void {
  const response: ErrorResponse = {
    error: {
      message: `Route ${req.method} ${req.path} not found`,
      code: 'NOT_FOUND',
      requestId: req.id || 'unknown',
    },
  };

  res.status(404).json(response);
}

/**
 * Async route wrapper to catch errors in async handlers
 */
export function asyncHandler<T extends any[]>(
  fn: (...args: T) => Promise<any>
) {
  return (...args: T): void => {
    const [req, res, next] = args as [Request, Response, NextFunction];
    Promise.resolve(fn(...args)).catch(next);
  };
}
