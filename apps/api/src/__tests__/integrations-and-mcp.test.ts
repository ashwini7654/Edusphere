import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app";
import { createStore } from "../lib/store";
import { computeWebhookSignature } from "../modules/integrations/payments";

const TEST_WEBHOOK_SECRET = "test-only-webhook-secret-for-vitest";

async function loginAs(
  app: ReturnType<typeof createApp>,
  email: string,
  password: string,
): Promise<string> {
  const res = await request(app)
    .post("/api/v1/auth/login")
    .send({ email, password })
    .expect(200);
  return res.body.data.accessToken as string;
}

describe("EdTech sandbox integrations (/api/v1/integrations)", () => {
  it("returns signed video playback URL for enrolled learner and blocks unenrolled (403)", async () => {
    const app = createApp();
    const enrolledToken = await loginAs(
      app,
      "learner@edusphere.local",
      "EduLearner!2026",
    );

    const okRes = await request(app)
      .get("/api/v1/integrations/video/cloud-foundations/cld-l2/playback")
      .set("Authorization", `Bearer ${enrolledToken}`)
      .expect(200);
    expect(okRes.body.data.protocol).toBe("hls");
    expect(okRes.body.data.playbackUrl).toContain("sig=");
    expect(okRes.body.data.sandbox).toBe(true);

    // Unenrolled user blocked
    const signupRes = await request(app)
      .post("/api/v1/auth/signup")
      .send({
        email: "no-video@edusphere.local",
        password: "StrongPassword!1",
        displayName: "No Video",
      })
      .expect(201);

    const blocked = await request(app)
      .get("/api/v1/integrations/video/cloud-foundations/cld-l2/playback")
      .set("Authorization", `Bearer ${signupRes.body.data.accessToken}`)
      .expect(403);
    expect(blocked.body.error.code).toBe("NOT_ENROLLED");
  });

  it("presigns valid files and rejects disallowed MIME types or oversized files (400)", async () => {
    const app = createApp();
    const token = await loginAs(
      app,
      "learner@edusphere.local",
      "EduLearner!2026",
    );

    const okRes = await request(app)
      .post("/api/v1/integrations/storage/presign")
      .set("Authorization", `Bearer ${token}`)
      .send({
        fileName: "architecture-memo.pdf",
        contentType: "application/pdf",
        sizeBytes: 1024 * 500,
        purpose: "assignment_submission",
      })
      .expect(201);
    expect(okRes.body.data.uploadUrl).toContain("sig=");

    const badMime = await request(app)
      .post("/api/v1/integrations/storage/presign")
      .set("Authorization", `Bearer ${token}`)
      .send({
        fileName: "malware.exe",
        contentType: "application/x-msdownload",
        sizeBytes: 1024,
      })
      .expect(400);
    expect(badMime.body.error.code).toBe("INVALID_FILE_TYPE");

    const tooLarge = await request(app)
      .post("/api/v1/integrations/storage/presign")
      .set("Authorization", `Bearer ${token}`)
      .send({
        fileName: "huge.pdf",
        contentType: "application/pdf",
        sizeBytes: 50 * 1024 * 1024,
      })
      .expect(400);
    expect(tooLarge.body.error.code).toBe("FILE_TOO_LARGE");
  });

  it("handles payment checkout idempotency, HMAC webhook verification, and replay-safe enrollment", async () => {
    const store = createStore();
    const app = createApp({
      store,
      configOverrides: { integrationWebhookSecret: TEST_WEBHOOK_SECRET },
    });

    const signupRes = await request(app)
      .post("/api/v1/auth/signup")
      .send({
        email: "buyer@edusphere.local",
        password: "StrongPassword!1",
        displayName: "Course Buyer",
      })
      .expect(201);
    const buyerToken = signupRes.body.data.accessToken as string;
    const buyerId = signupRes.body.data.user.id as string;

    const chk1 = await request(app)
      .post("/api/v1/integrations/payments/checkout")
      .set("Authorization", `Bearer ${buyerToken}`)
      .send({
        courseId: "data-analytics-lms",
        amountCents: 4900,
        currency: "USD",
        idempotencyKey: "chk-idem-100",
      })
      .expect(201);
    const chk2 = await request(app)
      .post("/api/v1/integrations/payments/checkout")
      .set("Authorization", `Bearer ${buyerToken}`)
      .send({
        courseId: "data-analytics-lms",
        amountCents: 4900,
        currency: "USD",
        idempotencyKey: "chk-idem-100",
      })
      .expect(200);
    expect(chk2.body.data.id).toBe(chk1.body.data.id);
    expect(chk2.body.meta.deduplicated).toBe(true);

    const webhookPayload = {
      eventId: "evt-pay-001",
      type: "payment.succeeded",
      data: {
        sessionId: chk1.body.data.id,
        userId: buyerId,
        courseId: "data-analytics-lms",
        amountCents: 4900,
      },
    };
    const raw = JSON.stringify(webhookPayload);
    const validSig = computeWebhookSignature(raw, TEST_WEBHOOK_SECRET);

    // Invalid signature -> 401
    const badSig = await request(app)
      .post("/api/v1/integrations/payments/webhook")
      .set("x-edusphere-signature", "deadbeef")
      .send(webhookPayload)
      .expect(401);
    expect(badSig.body.error.code).toBe("INVALID_WEBHOOK_SIGNATURE");

    // Valid signature -> processes and enrolls once
    const okHook = await request(app)
      .post("/api/v1/integrations/payments/webhook")
      .set("x-edusphere-signature", validSig)
      .send(webhookPayload)
      .expect(200);
    expect(okHook.body.data.processed).toBe(true);
    expect(okHook.body.data.enrolled).toBe(true);

    // Duplicate webhook -> no double-enrollment
    const dupHook = await request(app)
      .post("/api/v1/integrations/payments/webhook")
      .set("x-edusphere-signature", validSig)
      .send(webhookPayload)
      .expect(200);
    expect(dupHook.body.data.duplicate).toBe(true);
    expect(dupHook.body.data.enrolled).toBe(false);

    const enrollments = store.enrollments.filter(
      (e) => e.userId === buyerId && e.courseId === "data-analytics-lms",
    );
    expect(enrollments.length).toBe(1);
  });

  it("generates a valid RFC-5545 .ics calendar invite", async () => {
    const app = createApp();
    const token = await loginAs(
      app,
      "learner@edusphere.local",
      "EduLearner!2026",
    );

    const res = await request(app)
      .post("/api/v1/integrations/calendar/invite")
      .set("Authorization", `Bearer ${token}`)
      .send({
        title: "Resilience Blueprint Due",
        description: "Submit your memo before deadline.",
        startIso: "2026-12-30T16:00:00.000Z",
        endIso: "2026-12-30T17:00:00.000Z",
      })
      .expect(200);

    expect(res.body.data.contentType).toBe("text/calendar");
    expect(res.body.data.ics).toContain("BEGIN:VCALENDAR");
    expect(res.body.data.ics).toContain("BEGIN:VEVENT");
    expect(res.body.data.ics).toContain("SUMMARY:Resilience Blueprint Due");
    expect(res.body.data.ics).toContain("END:VCALENDAR");
  });
});

describe("MCP-compatible tool registry (/api/v1/mcp)", () => {
  it("lists tool JSON schemas, executes read-only tools, and routes write tool to HITL approvals", async () => {
    const store = createStore();
    const app = createApp({ store });
    const learnerToken = await loginAs(
      app,
      "learner@edusphere.local",
      "EduLearner!2026",
    );
    const authorToken = await loginAs(
      app,
      "author@edusphere.local",
      "EduAuthor!2026",
    );

    // List tools
    const listRes = await request(app)
      .get("/api/v1/mcp/tools")
      .set("Authorization", `Bearer ${learnerToken}`)
      .expect(200);
    expect(listRes.body.data.length).toBe(3);
    expect(listRes.body.data.every((t: { inputJsonSchema: unknown }) => Boolean(t.inputJsonSchema))).toBe(true);

    // Read-only course search
    const searchRes = await request(app)
      .post("/api/v1/mcp/tools/call")
      .set("Authorization", `Bearer ${learnerToken}`)
      .send({
        toolName: "edusphere_search_courses",
        arguments: { query: "cloud", difficulty: "Beginner" },
      })
      .expect(200);
    expect(searchRes.body.data.mode).toBe("read_only");
    expect(searchRes.body.data.result.total).toBe(1);

    // Read-only learner progress
    const progRes = await request(app)
      .post("/api/v1/mcp/tools/call")
      .set("Authorization", `Bearer ${learnerToken}`)
      .send({
        toolName: "edusphere_get_learner_progress",
        arguments: { courseId: "cloud-foundations" },
      })
      .expect(200);
    expect(progRes.body.data.result.completedLessons).toBe(1);

    // Write tool creates pending_approval (never publishes directly)
    const pubRes = await request(app)
      .post("/api/v1/mcp/tools/call")
      .set("Authorization", `Bearer ${authorToken}`)
      .send({
        toolName: "edusphere_request_course_publish",
        arguments: {
          courseId: "authoring-studio-draft",
          idempotencyKey: "mcp-pub-1",
          summary: "Request publish approval for authoring workshop",
        },
      })
      .expect(200);
    expect(pubRes.body.data.mode).toBe("write");
    expect(pubRes.body.data.result.status).toBe("pending_approval");
    expect(store.courses.get("authoring-studio-draft")?.status).toBe("draft");
  });

  it("blocks unlisted or unsafe MCP tools with 403 TOOL_NOT_ALLOWED", async () => {
    const app = createApp();
    const token = await loginAs(
      app,
      "admin@edusphere.local",
      "EduAdmin!2026",
    );

    const res = await request(app)
      .post("/api/v1/mcp/tools/call")
      .set("Authorization", `Bearer ${token}`)
      .send({
        toolName: "run_shell_command",
        arguments: { cmd: "ls" },
      })
      .expect(403);
    expect(res.body.error.code).toBe("TOOL_NOT_ALLOWED");
  });
});
