// backend/src/middleware/validate.ts
import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';
import { AppError } from './error';

export const validate = (schema: ZodSchema) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      await schema.parseAsync({
        body: req.body,
        query: req.query,
        params: req.params,
      });
      next();
    } catch (error: any) {
      const errors = error.errors?.map((e: any) => ({
        field: e.path.join('.'),
        message: e.message,
      }));

      const [first] = error.errors ?? [];
      const label = String(first?.path.at(-1) ?? '')
        .replace(/([A-Z])/g, ' $1')
        .toLowerCase();

      return res.status(400).json({
        success: false,
        message: first ? `${label.charAt(0).toUpperCase()}${label.slice(1)}: ${first.message}` : 'Validation failed',
        errors,
      });
    }
  };
};
