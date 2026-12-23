import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import type { AppConfig } from "../../config/env";
import { sendSuccess } from "../../lib/response";
import type { InMemoryStore } from "../../lib/store";
import { createAuthMiddleware } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { EmailCalendarSandbox } from "./notifications";
import { PaymentSandboxAdapter } from "./payments";
import { StorageSandboxAdapter } from "./storage";
import { VideoSandboxAdapter } from "./video";

const presignSchema = z.object({
  fileName: z.string().trim().min(1).max(160),
  contentType: z.string().trim().min(3).max(120),
  sizeBytes: z.coerce.number().int(),
  purpose: z.enum(["assignment_submission", "course_asset"]).default("assignment_submission"),
});

const calendarInviteSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().min(2).max(500),
  startIso: z.string().datetime(),
  endIso: z.string().datetime(),
  organizerEmail: z.string().email().optional(),
});

const checkoutSchema = z.object({
  courseId: z.string().trim().min(1),
  amountCents: z.coerce.number().int().positive().max(1_000_000),
  currency: z.string().trim().length(3).default("USD"),
  idempotencyKey: z.string().trim().min(3).max(128),
});

const webhookSchema = z.object({
  eventId: z.string().trim().min(1),
  type: z.enum(["payment.succeeded", "payment.failed"]),
  data: z.object({
    sessionId: z.string().trim().min(1),
    userId: z.string().trim().min(1),
    courseId: z.string().trim().min(1),
    amountCents: z.coerce.number().int().nonnegative(),
  }),
});

export function createIntegrationsRouter(
  store: InMemoryStore,
  config: AppConfig,
): Router {
  const router = Router();
  const { requireAuth } = createAuthMiddleware(config);

  const video = new VideoSandboxAdapter(store, config.integrationSigningSecret);
  const storage = new StorageSandboxAdapter(config.integrationSigningSecret);
  const emailCalendar = new EmailCalendarSandbox();
  const payments = new PaymentSandboxAdapter(
    store,
    emailCalendar,
    config.integrationWebhookSecret,
  );

  router.get(
    "/video/:courseId/:lessonId/playback",
    requireAuth,
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const manifest = video.getSignedPlayback(
          req.user!.userId,
          req.params.courseId,
          req.params.lessonId,
        );
        sendSuccess(res, manifest, 200);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    "/storage/presign",
    requireAuth,
    validate({ body: presignSchema }),
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const result = storage.presign(req.user!.userId, req.body);
        sendSuccess(res, result, 201);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    "/calendar/invite",
    requireAuth,
    validate({ body: calendarInviteSchema }),
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const invite = emailCalendar.generateIcsInvite(req.body);
        sendSuccess(res, invite, 200);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    "/payments/checkout",
    requireAuth,
    validate({ body: checkoutSchema }),
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const { session, deduplicated } = payments.createCheckout({
          userId: req.user!.userId,
          ...req.body,
        });
        sendSuccess(res, session, deduplicated ? 200 : 201, { deduplicated });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    "/payments/webhook",
    validate({ body: webhookSchema }),
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const rawBody = JSON.stringify(req.body);
        payments.verifySignature(rawBody, req.header("x-edusphere-signature"));
        const outcome = payments.processWebhook(req.body);
        sendSuccess(res, outcome, 200);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
