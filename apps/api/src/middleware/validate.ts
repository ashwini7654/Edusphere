import type { NextFunction, Request, Response } from "express";
import type { ZodSchema } from "zod";
import { badRequest } from "../lib/errors";

export interface ValidationSchemas {
  body?: ZodSchema;
  query?: ZodSchema;
  params?: ZodSchema;
}

export function validate(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (!result.success) {
        next(
          badRequest(
            "VALIDATION_ERROR",
            "Invalid route parameters",
            result.error.flatten().fieldErrors,
          ),
        );
        return;
      }
      req.params = result.data;
    }

    if (schemas.query) {
      const result = schemas.query.safeParse(req.query);
      if (!result.success) {
        next(
          badRequest(
            "VALIDATION_ERROR",
            "Invalid query parameters",
            result.error.flatten().fieldErrors,
          ),
        );
        return;
      }
      req.query = result.data;
    }

    if (schemas.body) {
      const result = schemas.body.safeParse(req.body);
      if (!result.success) {
        next(
          badRequest(
            "VALIDATION_ERROR",
            "Invalid request body",
            result.error.flatten().fieldErrors,
          ),
        );
        return;
      }
      req.body = result.data;
    }

    next();
  };
}
