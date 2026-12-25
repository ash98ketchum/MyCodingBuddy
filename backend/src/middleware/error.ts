// backend/src/middleware/error.ts
import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import { config } from '@/config';

export class AppError extends Error {
  statusCode: number;
  isOperational: boolean;
  /** The form field the message belongs to, so the page can show it there. */
  field?: string;

  constructor(message: string, statusCode: number, field?: string) {
    super(message);
    this.statusCode = statusCode;
    this.field = field;
    this.isOperational = true;

    Error.captureStackTrace(this, this.constructor);
  }
}

const PRISMA_ERRORS: Record<string, { statusCode: number; message: string }> = {
  P2000: { statusCode: 400, message: 'A provided value is too long' },
  P2002: { statusCode: 409, message: 'A record with these details already exists' },
  P2003: { statusCode: 409, message: 'This record is linked to other records' },
  P2006: { statusCode: 400, message: 'Invalid value provided' },
  P2014: { statusCode: 409, message: 'This record is linked to other records' },
  P2023: { statusCode: 400, message: 'Invalid value provided' },
  P2025: { statusCode: 404, message: 'Record not found' },
};

const toClientError = (err: any): { statusCode: number; message: string; field?: string } | undefined => {
  if (err instanceof AppError) return err;
  if (err instanceof Prisma.PrismaClientValidationError) {
    return { statusCode: 400, message: 'Invalid value provided' };
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) return PRISMA_ERRORS[err.code];
  // Prisma does not map Postgres RESTRICT violations (23001) to a P-code
  if (err instanceof Prisma.PrismaClientUnknownRequestError && err.message.includes('"23001"')) {
    return PRISMA_ERRORS.P2003;
  }
  if (err?.type === 'entity.parse.failed') {
    return { statusCode: 400, message: 'Request body is not valid JSON' };
  }
  if (err?.type === 'entity.too.large') {
    return { statusCode: 413, message: 'Request body is too large' };
  }
  if (err instanceof URIError) return { statusCode: 400, message: 'Invalid URL' };
  return undefined;
};

export const errorHandler = (
  err: Error | AppError,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const clientError = toClientError(err);

  if (clientError) {
    if (config.isDevelopment && !(err instanceof AppError)) console.warn(err.message);
    return res.status(clientError.statusCode).json({
      success: false,
      message: clientError.message,
      field: clientError.field,
    });
  }

  console.error('❌ Error:', err);

  return res.status(500).json({
    success: false,
    message: config.isDevelopment ? err.message : 'Internal server error',
    ...(config.isDevelopment && { stack: err.stack }),
  });
};

export const notFound = (req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found`,
  });
};
