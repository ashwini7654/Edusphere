import type { NextFunction, Request, Response } from "express";
import { sendError } from "../../lib/response";

export interface RateLimitOptions {
  maxRequests: number;
  windowMs: number;
}

/**
 * Lightweight per-user/IP in-memory sliding-window rate limiter for AI endpoints.
 */
export function createAiRateLimiter(options: RateLimitOptions) {
  const hits = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const key = req.user?.userId ? `user:${req.user.userId}` : `ip:${req.ip ?? "unknown"}`;
    const now = Date.now();
    const cutoff = now - options.windowMs;

    const recent = (hits.get(key) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= options.maxRequests) {
      const oldest = recent[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      sendError(
        res,
        429,
        "RATE_LIMITED",
        `AI rate limit exceeded (${options.maxRequests} requests per ${Math.round(options.windowMs / 1000)}s). Try again later.`,
      );
      return;
    }

    recent.push(now);
    hits.set(key, recent);
    next();
  };
}
