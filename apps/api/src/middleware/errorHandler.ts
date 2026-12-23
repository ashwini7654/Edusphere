import type { NextFunction, Request, Response } from "express";
import { AppError } from "../lib/errors";
import { sendError } from "../lib/response";

export function notFoundHandler(req: Request, res: Response): void {
  sendError(
    res,
    404,
    "NOT_FOUND",
    `Route ${req.method} ${req.originalUrl} not found`,
  );
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.code, err.message, err.details);
    return;
  }

  // Handle malformed JSON bodies safely
  if (
    err instanceof SyntaxError &&
    "status" in err &&
    (err as { status?: number }).status === 400
  ) {
    sendError(res, 400, "INVALID_JSON", "Malformed JSON request body");
    return;
  }

  // Log minimal metadata only — never leak stack traces or secrets to clients
  const message = err instanceof Error ? err.message : "Unknown error";
  console.error(
    `[api] unhandled error requestId=${req.requestId ?? "unknown"} method=${req.method} path=${req.path} msg=${message}`,
  );

  sendError(
    res,
    500,
    "INTERNAL_SERVER_ERROR",
    "An unexpected error occurred",
  );
}
