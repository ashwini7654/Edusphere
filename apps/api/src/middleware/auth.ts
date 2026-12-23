import type { NextFunction, Request, Response } from "express";
import type { AppConfig } from "../config/env";
import { forbidden, unauthorized } from "../lib/errors";
import { verifyAccessToken } from "../lib/tokens";
import type { Role } from "../types/domain";

export const ACCESS_COOKIE_NAME = "edusphere_access_token";
export const REFRESH_COOKIE_NAME = "edusphere_refresh_token";

function extractToken(req: Request): string | null {
  const authHeader = req.header("authorization");
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const cookieToken = req.cookies?.[ACCESS_COOKIE_NAME];
  if (typeof cookieToken === "string" && cookieToken.trim()) {
    return cookieToken.trim();
  }
  return null;
}

export function createAuthMiddleware(config: AppConfig) {
  function requireAuth(req: Request, _res: Response, next: NextFunction): void {
    const token = extractToken(req);
    if (!token) {
      next(unauthorized("AUTH_REQUIRED", "Authentication token is required"));
      return;
    }
    try {
      const payload = verifyAccessToken(token, config);
      req.user = {
        userId: payload.sub,
        email: payload.email,
        role: payload.role,
      };
      next();
    } catch {
      next(unauthorized("INVALID_TOKEN", "Access token is invalid or expired"));
    }
  }

  function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
    const token = extractToken(req);
    if (!token) {
      next();
      return;
    }
    try {
      const payload = verifyAccessToken(token, config);
      req.user = {
        userId: payload.sub,
        email: payload.email,
        role: payload.role,
      };
    } catch {
      // Optional auth ignores invalid tokens and proceeds unauthenticated.
    }
    next();
  }

  return { requireAuth, optionalAuth };
}

export function requireRole(...allowedRoles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(unauthorized("AUTH_REQUIRED", "Authentication token is required"));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(
        forbidden(
          "INSUFFICIENT_ROLE",
          `Requires one of the following roles: ${allowedRoles.join(", ")}`,
        ),
      );
      return;
    }
    next();
  };
}
