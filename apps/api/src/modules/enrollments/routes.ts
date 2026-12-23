import { Router } from "express";
import type { AppConfig } from "../../config/env";
import type { InMemoryStore } from "../../lib/store";
import { createAuthMiddleware } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { EnrollmentsController } from "./controller";
import { enrollSchema } from "./schemas";
import { EnrollmentsService } from "./service";

export function createEnrollmentsRouter(store: InMemoryStore, config: AppConfig): Router {
  const router = Router();
  const service = new EnrollmentsService(store);
  const controller = new EnrollmentsController(service);
  const { requireAuth } = createAuthMiddleware(config);

  router.get("/", requireAuth, controller.listMine);
  router.post("/", requireAuth, validate({ body: enrollSchema }), controller.enroll);

  return router;
}
