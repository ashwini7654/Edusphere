import { Router } from "express";
import type { AppConfig } from "../../config/env";
import type { InMemoryStore } from "../../lib/store";
import { createAuthMiddleware } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { AiController } from "./controller";
import { aiAssistRequestSchema } from "./schemas";
import { AiService } from "./service";

export function createAiRouter(store: InMemoryStore, config: AppConfig): Router {
  const router = Router();
  const service = new AiService(store, config);
  const controller = new AiController(service);
  const { optionalAuth } = createAuthMiddleware(config);

  router.get("/status", controller.status);
  router.post(
    "/assist",
    optionalAuth,
    validate({ body: aiAssistRequestSchema }),
    controller.assist,
  );

  return router;
}
