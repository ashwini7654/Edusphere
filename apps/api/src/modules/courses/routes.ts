import { Router } from "express";
import type { AppConfig } from "../../config/env";
import type { InMemoryStore } from "../../lib/store";
import { createAuthMiddleware, requireRole } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { CoursesController } from "./controller";
import {
  addLessonSchema,
  addTopicSchema,
  createCourseSchema,
  listCoursesQuerySchema,
  setCourseStatusSchema,
  updateCourseSchema,
} from "./schemas";
import { CoursesService } from "./service";

export function createCoursesRouter(store: InMemoryStore, config: AppConfig): Router {
  const router = Router();
  const service = new CoursesService(store);
  const controller = new CoursesController(service);
  const { requireAuth, optionalAuth } = createAuthMiddleware(config);

  const requireAuthor = requireRole("course_author", "instructor", "admin");

  router.get(
    "/",
    optionalAuth,
    validate({ query: listCoursesQuerySchema }),
    controller.list,
  );
  router.get("/:courseId", optionalAuth, controller.getById);

  router.post(
    "/",
    requireAuth,
    requireAuthor,
    validate({ body: createCourseSchema }),
    controller.create,
  );
  router.patch(
    "/:courseId",
    requireAuth,
    requireAuthor,
    validate({ body: updateCourseSchema }),
    controller.update,
  );
  router.patch(
    "/:courseId/status",
    requireAuth,
    requireAuthor,
    validate({ body: setCourseStatusSchema }),
    controller.setStatus,
  );
  router.post(
    "/:courseId/topics",
    requireAuth,
    requireAuthor,
    validate({ body: addTopicSchema }),
    controller.addTopic,
  );
  router.post(
    "/:courseId/topics/:topicId/lessons",
    requireAuth,
    requireAuthor,
    validate({ body: addLessonSchema }),
    controller.addLesson,
  );

  return router;
}
