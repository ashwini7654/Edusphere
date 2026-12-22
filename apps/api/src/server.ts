import express, { type Express, type Request, type Response } from "express";
import { env } from "./config/env";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";

export function createApp(): Express {
  const app = express();

  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));

  // Liveness probe — confirms the Express process is up.
  app.get("/health", (_req: Request, res: Response) => {
    res.status(200).json({
      status: "ok",
      service: "edusphere-api",
      environment: env.nodeEnv,
      timestamp: new Date().toISOString(),
    });
  });

  // Readiness probe — will verify PostgreSQL, Redis, and upstream dependencies
  // once persistence and queue wiring are added.
  app.get("/ready", (_req: Request, res: Response) => {
    res.status(200).json({
      status: "ready",
      service: "edusphere-api",
      aiProvider: env.aiProvider,
      checks: {
        database: "not_configured",
        redis: "not_configured",
        pythonAnalytics: "not_configured",
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

if (require.main === module) {
  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[api] edusphere-api listening on port ${env.port}`);
  });

  const shutdown = (signal: string) => {
    console.log(`[api] received ${signal}, shutting down gracefully`);
    server.close(() => {
      process.exit(0);
    });
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}
