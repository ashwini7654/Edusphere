import { Router } from "express";
import type { AppConfig } from "../../config/env";
import type { InMemoryStore } from "../../lib/store";
import { createAuthMiddleware, requireRole } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { AssignmentsController } from "./controller";
import { gradeSubmissionSchema, submitAssignmentSchema } from "./schemas";
import { AssignmentsService } from "./service";

export function createAssignmentsRouter(store: InMemoryStore, config: AppConfig): Router {
  const router = Router();
  const service = new AssignmentsService(store);
  const controller = new AssignmentsController(service);
  const { requireAuth } = createAuthMiddleware(config);
  const requireGrader = requireRole("assessor", "instructor", "admin");

  router.get("/submissions/queue", requireAuth, requireGrader, controller.listQueue);
  router.post(
    "/submissions/:submissionId/grade",
    requireAuth,
    requireGrader,
    validate({ body: gradeSubmissionSchema }),
    controller.grade,
  );
  router.get("/:assignmentId", requireAuth, controller.getAssignment);
  router.post(
    "/:assignmentId/submissions",
    requireAuth,
    validate({ body: submitAssignmentSchema }),
    controller.submit,
  );

  return router;
}
