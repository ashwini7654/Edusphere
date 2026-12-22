export interface AppConfig {
  nodeEnv: string;
  port: number;
  logLevel: string;
  corsOrigin: string;
  pythonAnalyticsUrl: string;
  aiProvider: string;
}

const parsePort = (raw: string | undefined, fallback: number): number => {
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 && parsed < 65536
    ? parsed
    : fallback;
};

export const env: AppConfig = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: parsePort(process.env.API_PORT ?? process.env.PORT, 4000),
  logLevel: process.env.LOG_LEVEL ?? "info",
  corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:3000",
  pythonAnalyticsUrl:
    process.env.PYTHON_ANALYTICS_URL ?? "http://localhost:8000",
  aiProvider: process.env.AI_PROVIDER ?? "mock",
};
