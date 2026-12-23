import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import type { AppConfig } from "../config/env";
import type { Role } from "../types/domain";

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: Role;
  typ: "access";
}

export interface RefreshTokenPayload {
  sub: string;
  jti: string;
  typ: "refresh";
}

export function signAccessToken(
  user: { id: string; email: string; role: Role },
  config: AppConfig,
): string {
  const payload: AccessTokenPayload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    typ: "access",
  };
  return jwt.sign(payload, config.jwtAccessSecret, {
    expiresIn: config.jwtAccessTtlSeconds,
  });
}

export function signRefreshToken(
  userId: string,
  config: AppConfig,
): { token: string; jti: string; expiresAt: number } {
  const jti = crypto.randomUUID();
  const payload: RefreshTokenPayload = {
    sub: userId,
    jti,
    typ: "refresh",
  };
  const token = jwt.sign(payload, config.jwtRefreshSecret, {
    expiresIn: config.jwtRefreshTtlSeconds,
  });
  const expiresAt = Date.now() + config.jwtRefreshTtlSeconds * 1000;
  return { token, jti, expiresAt };
}

export function verifyAccessToken(
  token: string,
  config: AppConfig,
): AccessTokenPayload {
  const decoded = jwt.verify(token, config.jwtAccessSecret) as AccessTokenPayload;
  if (decoded.typ !== "access" || !decoded.sub) {
    throw new Error("Invalid access token type");
  }
  return decoded;
}

export function verifyRefreshToken(
  token: string,
  config: AppConfig,
): RefreshTokenPayload {
  const decoded = jwt.verify(token, config.jwtRefreshSecret) as RefreshTokenPayload;
  if (decoded.typ !== "refresh" || !decoded.sub || !decoded.jti) {
    throw new Error("Invalid refresh token type");
  }
  return decoded;
}
