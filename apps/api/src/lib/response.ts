import type { Response } from "express";

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
  meta: Record<string, unknown> = {},
): void {
  res.status(statusCode).json({
    data,
    meta: {
      requestId: res.req?.requestId ?? "unknown",
      timestamp: new Date().toISOString(),
      ...meta,
    },
  });
}

export function sendError(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details?: unknown,
): void {
  const body: {
    error: {
      code: string;
      message: string;
      requestId: string;
      details?: unknown;
    };
  } = {
    error: {
      code,
      message,
      requestId: res.req?.requestId ?? "unknown",
    },
  };
  if (details !== undefined) {
    body.error.details = details;
  }
  res.status(statusCode).json(body);
}
