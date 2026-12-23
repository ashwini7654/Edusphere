import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type Express, type Request, type Response } from "express";
import helmet from "helmet";
import { loadConfig, type AppConfig } from "./config/env";
import { createStore, type InMemoryStore } from "./lib/store";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";
import { requestIdMiddleware } from "./middleware/requestId";
import { createAgentRouter } from "./modules/agent/routes";
import { createAiRouter } from "./modules/ai/routes";
import { createAssessmentsRouter } from "./modules/assessments/routes";
import { createAssignmentsRouter } from "./modules/assignments/routes";
import { createAuthRouter } from "./modules/auth/routes";
import { createCertificatesRouter } from "./modules/certificates/routes";
import { createCoursesRouter } from "./modules/courses/routes";
import { createEnrollmentsRouter } from "./modules/enrollments/routes";
import { createIntegrationsRouter } from "./modules/integrations/routes";
import { createMcpRouter } from "./modules/mcp/routes";
import { createNotificationsRouter } from "./modules/notifications/routes";
import {
  createObservabilityMiddleware,
  ObservabilityMetrics,
} from "./modules/observability/metrics";
import { createProgressRouter } from "./modules/progress/routes";

export interface CreateAppOptions {
  store?: InMemoryStore;
  configOverrides?: Partial<AppConfig>;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const config = loadConfig(options.configOverrides);
  const store = options.store ?? createStore();
  const metrics = new ObservabilityMetrics();
  const app = express();

  app.disable("x-powered-by");
  app.use(helmet());
  app.use(
    cors({
      origin: config.corsOrigin.split(",").map((s) => s.trim()),
      credentials: true,
    }),
  );
  app.use(requestIdMiddleware);
  app.use(createObservabilityMiddleware(metrics));
  app.use(cookieParser());
  app.use(express.json({ limit: "1mb" }));

  // Operational probes
  app.get("/health", (_req: Request, res: Response) => {
    res.status(200).json({
      status: "ok",
      service: "edusphere-api",
      environment: config.nodeEnv,
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/ready", (_req: Request, res: Response) => {
    const dbConfigured = Boolean(process.env.DATABASE_URL);
    const overallStatus = config.aiEnabled ? "ready" : "degraded";
    res.status(200).json({
      status: overallStatus,
      service: "edusphere-api",
      store: dbConfigured ? "postgresql" : "in_memory_seeded",
      aiEnabled: config.aiEnabled,
      aiProvider: config.aiProvider,
      checks: {
        database: dbConfigured ? "configured" : "in_memory_sandbox",
        redis: process.env.REDIS_URL ? "configured" : "not_configured",
        pythonAnalytics: config.pythonAnalyticsUrl ? "configured" : "not_configured",
        ai: config.aiEnabled ? "available" : "disabled_degraded",
      },
      timestamp: new Date().toISOString(),
    });
  });

  const handleMetrics = (req: Request, res: Response) => {
    const wantsProm =
      req.query.format === "prometheus" ||
      (req.header("accept") ?? "").includes("text/plain");
    if (wantsProm) {
      res.status(200).type("text/plain; version=0.0.4").send(metrics.toPrometheusText());
      return;
    }
    res.status(200).json({
      data: metrics.snapshot(),
      meta: {
        requestId: req.requestId,
        timestamp: new Date().toISOString(),
      },
    });
  };

  app.get("/metrics", handleMetrics);

  // Versioned REST API (/api/v1)
  const v1 = express.Router();
  v1.use("/auth", createAuthRouter(store, config));
  v1.use("/courses", createCoursesRouter(store, config));
  v1.use("/enrollments", createEnrollmentsRouter(store, config));
  v1.use("/progress", createProgressRouter(store, config));
  v1.use("/assessments", createAssessmentsRouter(store, config));
  v1.use("/assignments", createAssignmentsRouter(store, config));
  v1.use("/certificates", createCertificatesRouter(store, config));
  v1.use("/notifications", createNotificationsRouter(store, config));
  v1.use("/ai", createAiRouter(store, config));
  v1.use("/agent", createAgentRouter(store, config));
  v1.use("/integrations", createIntegrationsRouter(store, config));
  v1.use("/mcp", createMcpRouter(store, config));
  v1.get("/metrics", handleMetrics);
  app.use("/api/v1", v1);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
