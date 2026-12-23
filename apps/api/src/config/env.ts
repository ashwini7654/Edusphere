import crypto from "node:crypto";

export interface AppConfig {
  nodeEnv: string;
  port: number;
  logLevel: string;
  corsOrigin: string;
  pythonAnalyticsUrl: string;
  jwtAccessSecret: string;
  jwtRefreshSecret: string;
  jwtAccessTtlSeconds: number;
  jwtRefreshTtlSeconds: number;
  cookieSecure: boolean;
  aiEnabled: boolean;
  aiProvider: string;
  aiModel: string;
  aiTimeoutMs: number;
  aiMaxRetries: number;
  aiRateLimitMax: number;
  aiRateLimitWindowMs: number;
  integrationWebhookSecret: string;
  integrationSigningSecret: string;
}

const parsePositiveInt = (raw: string | undefined, fallback: number): number => {
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

const parseNonNegativeInt = (raw: string | undefined, fallback: number): number => {
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
};

const parseBool = (raw: string | undefined, fallback: boolean): boolean => {
  if (raw === undefined) return fallback;
  return raw.toLowerCase() === "true" || raw === "1";
};

// Ephemeral dev/test signing keys avoid hardcoding secrets in source control.
const ephemeralAccessSecret = crypto.randomBytes(32).toString("hex");
const ephemeralRefreshSecret = crypto.randomBytes(32).toString("hex");
const ephemeralWebhookSecret = crypto.randomBytes(32).toString("hex");
const ephemeralSigningSecret = crypto.randomBytes(32).toString("hex");

export function loadConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  const base: AppConfig = {
    nodeEnv: process.env.NODE_ENV ?? "development",
    port: parsePositiveInt(process.env.API_PORT ?? process.env.PORT, 4000),
    logLevel: process.env.LOG_LEVEL ?? "info",
    corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:3000",
    pythonAnalyticsUrl:
      process.env.PYTHON_ANALYTICS_URL ?? "http://localhost:8000",
    jwtAccessSecret: process.env.JWT_ACCESS_SECRET || ephemeralAccessSecret,
    jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || ephemeralRefreshSecret,
    jwtAccessTtlSeconds: parsePositiveInt(process.env.JWT_ACCESS_TTL_SECONDS, 900), // 15 min
    jwtRefreshTtlSeconds: parsePositiveInt(process.env.JWT_REFRESH_TTL_SECONDS, 604800), // 7 days
    cookieSecure: parseBool(process.env.COOKIE_SECURE, process.env.NODE_ENV === "production"),
    aiEnabled: parseBool(process.env.AI_ENABLED, true),
    aiProvider: process.env.AI_PROVIDER ?? "mock",
    aiModel: process.env.AI_MODEL ?? "edusphere-mock-v1",
    aiTimeoutMs: parsePositiveInt(process.env.AI_TIMEOUT_MS, 5000),
    aiMaxRetries: parseNonNegativeInt(process.env.AI_MAX_RETRIES, 2),
    aiRateLimitMax: parsePositiveInt(process.env.AI_RATE_LIMIT_MAX, 30),
    aiRateLimitWindowMs: parsePositiveInt(process.env.AI_RATE_LIMIT_WINDOW_MS, 60_000),
    integrationWebhookSecret: process.env.WEBHOOK_SECRET || ephemeralWebhookSecret,
    integrationSigningSecret: process.env.MEDIA_SIGNING_SECRET || ephemeralSigningSecret,
  };

  return { ...base, ...overrides };
}

export const env: AppConfig = loadConfig();
