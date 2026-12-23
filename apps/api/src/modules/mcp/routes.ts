import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import type { AppConfig } from "../../config/env";
import { sendSuccess } from "../../lib/response";
import type { InMemoryStore } from "../../lib/store";
import { createAuthMiddleware } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { McpToolRegistry } from "./registry";

const callToolSchema = z.object({
  toolName: z.string().trim().min(1).max(80),
  arguments: z.record(z.unknown()).default({}),
});

export function createMcpRouter(store: InMemoryStore, config: AppConfig): Router {
  const router = Router();
  const registry = new McpToolRegistry(store);
  const { requireAuth } = createAuthMiddleware(config);

  router.get("/tools", requireAuth, (_req: Request, res: Response) => {
    sendSuccess(res, registry.listTools(), 200);
  });

  router.post(
    "/tools/call",
    requireAuth,
    validate({ body: callToolSchema }),
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const outcome = registry.callTool(
          req.body.toolName,
          req.body.arguments,
          req.user!,
        );
        sendSuccess(res, outcome, 200);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
