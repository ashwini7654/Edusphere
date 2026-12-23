import { Router } from "express";
import type { AppConfig } from "../../config/env";
import type { InMemoryStore } from "../../lib/store";
import { createAuthMiddleware } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { AssessmentsController } from "./controller";
import { submitAttemptSchema } from "./schemas";
import { AssessmentsService } from "./service";

export function createAssessmentsRouter(store: InMemoryStore, config: AppConfig): Router {
  const router = Router();
  const service = new AssessmentsService(store);
  const controller = new AssessmentsController(service);
  const { requireAuth } = createAuthMiddleware(config);

  router.get("/:assessmentId", requireAuth, controller.getById);
  router.post("/:assessmentId/attempts", requireAuth, controller.startAttempt);
  router.post(
    "/:assessmentId/attempts/:attemptId/submit",
    requireAuth,
    validate({ body: submitAttemptSchema }),
    controller.submitAttempt,
  );

  return router;
}
