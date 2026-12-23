import { Router } from "express";
import type { AppConfig } from "../../config/env";
import type { InMemoryStore } from "../../lib/store";
import { createAuthMiddleware } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { CertificatesController } from "./controller";
import { issueCertificateSchema } from "./schemas";
import { CertificatesService } from "./service";

export function createCertificatesRouter(store: InMemoryStore, config: AppConfig): Router {
  const router = Router();
  const service = new CertificatesService(store);
  const controller = new CertificatesController(service);
  const { requireAuth } = createAuthMiddleware(config);

  // Public verification endpoint
  router.get("/verify/:code", controller.verify);

  router.get("/", requireAuth, controller.listMine);
  router.get("/eligibility/:courseId", requireAuth, controller.checkEligibility);
  router.post(
    "/issue",
    requireAuth,
    validate({ body: issueCertificateSchema }),
    controller.issue,
  );

  return router;
}
