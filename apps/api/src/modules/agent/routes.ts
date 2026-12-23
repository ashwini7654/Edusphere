import { Router } from "express";
import type { AppConfig } from "../../config/env";
import type { InMemoryStore } from "../../lib/store";
import { createAuthMiddleware } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { AgentController } from "./controller";
import { startCoursePublishSchema } from "./schemas";
import {
  CoursePublishAgentWorkflow,
  InMemoryWorkflowCheckpointStore,
} from "./workflow";

export function createAgentRouter(store: InMemoryStore, config: AppConfig): Router {
  const router = Router();
  const checkpoints = new InMemoryWorkflowCheckpointStore();
  const workflow = new CoursePublishAgentWorkflow(store, checkpoints);
  const controller = new AgentController(workflow);
  const { requireAuth } = createAuthMiddleware(config);

  router.post(
    "/workflows/course-publish",
    requireAuth,
    validate({ body: startCoursePublishSchema }),
    controller.startCoursePublish,
  );
  router.get("/workflows/:runId", requireAuth, controller.getWorkflow);
  router.post("/workflows/:runId/resume", requireAuth, controller.resumeWorkflow);

  return router;
}
