import { Router } from "express";
import type { AppConfig } from "../../config/env";
import type { InMemoryStore } from "../../lib/store";
import { createAuthMiddleware } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { NotificationsController } from "./controller";
import { listNotificationsQuerySchema } from "./schemas";
import { NotificationsService } from "./service";

export function createNotificationsRouter(store: InMemoryStore, config: AppConfig): Router {
  const router = Router();
  const service = new NotificationsService(store);
  const controller = new NotificationsController(service);
  const { requireAuth } = createAuthMiddleware(config);

  router.get(
    "/",
    requireAuth,
    validate({ query: listNotificationsQuerySchema }),
    controller.list,
  );
  router.patch("/:notificationId/read", requireAuth, controller.markRead);
  router.post("/read-all", requireAuth, controller.markAllRead);

  return router;
}
