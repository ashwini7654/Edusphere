import { Router } from "express";
import type { AppConfig } from "../../config/env";
import type { InMemoryStore } from "../../lib/store";
import { createAuthMiddleware } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { AiApprovalsService } from "./approvals";
import { AiController } from "./controller";
import { createAiRateLimiter } from "./rateLimit";
import {
  aiAssistRequestSchema,
  approvalDecisionSchema,
  createApprovalProposalSchema,
} from "./schemas";
import { AiService } from "./service";

export function createAiRouter(store: InMemoryStore, config: AppConfig): Router {
  const router = Router();
  const service = new AiService(store, config);
  const approvals = new AiApprovalsService(store);
  const controller = new AiController(service, approvals);
  const { requireAuth, optionalAuth } = createAuthMiddleware(config);
  const aiRateLimit = createAiRateLimiter({
    maxRequests: config.aiRateLimitMax,
    windowMs: config.aiRateLimitWindowMs,
  });

  router.get("/status", controller.status);
  router.post(
    "/assist",
    optionalAuth,
    aiRateLimit,
    validate({ body: aiAssistRequestSchema }),
    controller.assist,
  );

  // Human-in-the-loop (HITL) approval workflow for consequential AI actions
  router.get("/approvals", requireAuth, controller.listApprovals);
  router.post(
    "/approvals",
    requireAuth,
    validate({ body: createApprovalProposalSchema }),
    controller.createProposal,
  );
  router.post(
    "/approvals/:id/decision",
    requireAuth,
    validate({ body: approvalDecisionSchema }),
    controller.decideApproval,
  );

  return router;
}
