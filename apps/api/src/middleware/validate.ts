// Validation Middleware

import { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError } from 'zod';
import { ValidationError } from '@ecommerce/shared-types';

function isZodError(error: unknown): error is ZodError {
  return error instanceof ZodError || (
    typeof error === 'object' && error !== null &&
    (error as { name?: unknown }).name === 'ZodError' &&
    Array.isArray((error as { issues?: unknown }).issues)
  );
}

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (error) {
      if (isZodError(error)) {
        const details = error.issues.map(e => ({
          field: e.path.join('.'),
          message: e.message,
          code: e.code,
        }));
        throw new ValidationError('Validation failed', { fields: details });
      }
      next(error);
    }
  };
}

export function validateQuery<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      req.query = schema.parse(req.query) as Request['query'];
      next();
    } catch (error) {
      if (isZodError(error)) {
        const details = error.issues.map(e => ({
          field: e.path.join('.'),
          message: e.message,
          code: e.code,
        }));
        throw new ValidationError('Validation failed', { fields: details });
      }
      next(error);
    }
  };
}

export function validateParams<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const paramsResult = schema.safeParse(req.params);
      if (paramsResult.success) {
        req.params = paramsResult.data as Request['params'];
      } else {
        // Most routes pass a scalar validator such as uuidSchema for their single
        // named route param (`:id`, `:productId`). Parse that value while retaining
        // Express's params object shape for controllers.
        const keys = Object.keys(req.params);
        if (keys.length !== 1) throw paramsResult.error;
        const key = keys[0];
        req.params = { ...req.params, [key]: schema.parse(req.params[key]) as string };
      }
      next();
    } catch (error) {
      if (isZodError(error)) {
        const details = error.issues.map(e => ({
          field: e.path.join('.'),
          message: e.message,
          code: e.code,
        }));
        throw new ValidationError('Validation failed', { fields: details });
      }
      next(error);
    }
  };
}
