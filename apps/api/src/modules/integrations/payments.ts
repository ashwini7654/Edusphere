import crypto from "node:crypto";
import { notFound, unauthorized } from "../../lib/errors";
import type { InMemoryStore } from "../../lib/store";
import type { EmailCalendarSandbox } from "./notifications";

export interface CheckoutSession {
  id: string;
  userId: string;
  courseId: string;
  amountCents: number;
  currency: string;
  status: "pending" | "paid";
  idempotencyKey: string;
  checkoutUrl: string;
  createdAt: string;
  sandbox: true;
}

export interface WebhookEventPayload {
  eventId: string;
  type: "payment.succeeded" | "payment.failed";
  data: {
    sessionId: string;
    userId: string;
    courseId: string;
    amountCents: number;
  };
}

export function computeWebhookSignature(
  payload: string,
  secret: string,
): string {
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

export class PaymentSandboxAdapter {
  private readonly sessions = new Map<string, CheckoutSession>();
  private readonly sessionByIdempotencyKey = new Map<string, string>();
  private readonly processedEventIds = new Set<string>();

  constructor(
    private readonly store: InMemoryStore,
    private readonly emailSandbox: EmailCalendarSandbox,
    private readonly webhookSecret: string,
  ) {}

  createCheckout(input: {
    userId: string;
    courseId: string;
    amountCents: number;
    currency: string;
    idempotencyKey: string;
  }): { session: CheckoutSession; deduplicated: boolean } {
    const course = this.store.courses.get(input.courseId);
    if (!course || course.status !== "published") {
      throw notFound("COURSE_NOT_FOUND", `Published course "${input.courseId}" not found`);
    }

    const existingId = this.sessionByIdempotencyKey.get(input.idempotencyKey);
    if (existingId) {
      const existing = this.sessions.get(existingId);
      if (existing) return { session: existing, deduplicated: true };
    }

    const id = `chk-${crypto.randomUUID().slice(0, 8)}`;
    const session: CheckoutSession = {
      id,
      userId: input.userId,
      courseId: input.courseId,
      amountCents: input.amountCents,
      currency: input.currency.toUpperCase(),
      status: "pending",
      idempotencyKey: input.idempotencyKey,
      checkoutUrl: `https://sandbox-pay.edusphere.local/checkout/${id}`,
      createdAt: new Date().toISOString(),
      sandbox: true,
    };

    this.sessions.set(id, session);
    this.sessionByIdempotencyKey.set(input.idempotencyKey, id);
    return { session, deduplicated: false };
  }

  verifySignature(rawBody: string, providedSignature: string | undefined): void {
    if (!providedSignature) {
      throw unauthorized(
        "INVALID_WEBHOOK_SIGNATURE",
        "Missing webhook signature header",
      );
    }

    const expected = computeWebhookSignature(rawBody, this.webhookSecret);
    const a = Buffer.from(expected, "hex");
    const b = Buffer.from(providedSignature.trim(), "hex");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw unauthorized(
        "INVALID_WEBHOOK_SIGNATURE",
        "Webhook signature verification failed",
      );
    }
  }

  processWebhook(payload: WebhookEventPayload): {
    processed: boolean;
    duplicate: boolean;
    enrolled: boolean;
  } {
    if (this.processedEventIds.has(payload.eventId)) {
      return { processed: false, duplicate: true, enrolled: false };
    }
    this.processedEventIds.add(payload.eventId);

    if (payload.type !== "payment.succeeded") {
      return { processed: true, duplicate: false, enrolled: false };
    }

    const session = this.sessions.get(payload.data.sessionId);
    if (session) {
      session.status = "paid";
    }

    // Idempotent enrollment: never double-enroll even across replays
    const alreadyEnrolled = this.store.enrollments.some(
      (e) =>
        e.userId === payload.data.userId && e.courseId === payload.data.courseId,
    );
    let enrolledNow = false;
    if (!alreadyEnrolled) {
      this.store.enrollments.push({
        id: `enr-${crypto.randomUUID().slice(0, 8)}`,
        userId: payload.data.userId,
        courseId: payload.data.courseId,
        enrolledAt: new Date().toISOString(),
      });
      enrolledNow = true;
    }

    const user = this.store.users.get(payload.data.userId);
    const course = this.store.courses.get(payload.data.courseId);
    if (user && course) {
      this.emailSandbox.queueEmail({
        to: user.email,
        subject: `Enrollment confirmed: ${course.title}`,
        body: `Your sandbox payment (${payload.data.amountCents} cents) succeeded.`,
        template: "payment_receipt",
      });
    }

    return { processed: true, duplicate: false, enrolled: enrolledNow };
  }
}
