import { Router } from "express";
import type { AppConfig } from "../../config/env";
import type { InMemoryStore } from "../../lib/store";
import { createAuthMiddleware } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { ProgressController } from "./controller";
import { completeLessonSchema } from "./schemas";
import { ProgressService } from "./service";

export function createProgressRouter(store: InMemoryStore, config: AppConfig): Router {
  const router = Router();
  const service = new ProgressService(store);
  const controller = new ProgressController(service);
  const { requireAuth } = createAuthMiddleware(config);

  router.get("/:courseId", requireAuth, controller.getCourseProgress);
  router.post(
    "/complete",
    requireAuth,
    validate({ body: completeLessonSchema }),
    controller.completeLesson,
  );

  return router;
}
