import { Router } from "express";
import type { AppConfig } from "../../config/env";
import type { InMemoryStore } from "../../lib/store";
import { createAuthMiddleware } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { AuthController } from "./controller";
import {
  loginSchema,
  refreshSchema,
  signupSchema,
  updateProfileSchema,
} from "./schemas";
import { AuthService } from "./service";

export function createAuthRouter(store: InMemoryStore, config: AppConfig): Router {
  const router = Router();
  const service = new AuthService(store, config);
  const controller = new AuthController(service, config);
  const { requireAuth } = createAuthMiddleware(config);

  router.post("/signup", validate({ body: signupSchema }), controller.signup);
  router.post("/login", validate({ body: loginSchema }), controller.login);
  router.post("/refresh", validate({ body: refreshSchema }), controller.refresh);
  router.post("/logout", controller.logout);
  router.get("/me", requireAuth, controller.me);
  router.patch(
    "/me",
    requireAuth,
    validate({ body: updateProfileSchema }),
    controller.updateMe,
  );

  return router;
}
