import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app";
import { createStore } from "../lib/store";
import {
  assertDeadlineNotPassed,
  assertSequentialLessonUnlock,
  evaluateCertificateEligibility,
  executeIdempotent,
  performReevaluation,
  transitionGradingState,
} from "../modules/engine/engine";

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

describe("Progress & Assessment Engine", () => {
  it("enforces sequential prerequisite unlock and allows valid sequential completion", () => {
    const store = createStore();
    const course = store.courses.get("cloud-foundations")!;

    // cld-l3 depends on cld-l2 (not completed yet)
    expect(() =>
      assertSequentialLessonUnlock(store, "usr-learner-1", course, "cld-l3"),
    ).toThrowError(/prerequisite/i);

    // cld-l2 depends on cld-l1 (already completed in seed)
    const l2 = assertSequentialLessonUnlock(
      store,
      "usr-learner-1",
      course,
      "cld-l2",
    );
    expect(l2.id).toBe("cld-l2");

    store.lessonProgress.push({
      userId: "usr-learner-1",
      courseId: course.id,
      lessonId: "cld-l2",
      completedAt: new Date().toISOString(),
    });
    const l3 = assertSequentialLessonUnlock(
      store,
      "usr-learner-1",
      course,
      "cld-l3",
    );
    expect(l3.id).toBe("cld-l3");
  });

  it("enforces assessment deadlines and idempotent submission handling", () => {
    expect(() =>
      assertDeadlineNotPassed(
        "2026-12-01T00:00:00.000Z",
        "2026-12-10T00:00:00.000Z",
        false,
      ),
    ).toThrowError(/deadline/i);

    // Late submissions allowed when policy permits
    expect(() =>
      assertDeadlineNotPassed(
        "2026-12-01T00:00:00.000Z",
        "2026-12-10T00:00:00.000Z",
        true,
      ),
    ).not.toThrow();

    const cache = new Map<string, unknown>();
    let runs = 0;
    const first = executeIdempotent(cache, "idem-submit-1", () => {
      runs += 1;
      return { attemptId: "att-1", scorePercent: 90 };
    });
    const second = executeIdempotent(cache, "idem-submit-1", () => {
      runs += 1;
      return { attemptId: "att-2", scorePercent: 40 };
    });

    expect(runs).toBe(1);
    expect(first.deduplicated).toBe(false);
    expect(second.deduplicated).toBe(true);
    expect(second.result).toEqual({ attemptId: "att-1", scorePercent: 90 });
  });

  it("enforces explicit grading state machine and records re-evaluation audit event", () => {
    expect(transitionGradingState("draft", "submitted")).toBe("submitted");
    expect(transitionGradingState("submitted", "grading")).toBe("grading");
    expect(transitionGradingState("grading", "graded")).toBe("graded");

    // Illegal jump rejected
    expect(() => transitionGradingState("draft", "graded")).toThrowError(
      /cannot transition/i,
    );

    const store = createStore();
    const res = performReevaluation(
      store,
      { userId: "usr-assessor-1", email: "assessor@edusphere.local", role: "assessor" },
      {
        entityId: "sub-seed-1",
        currentState: "graded",
        previousScore: 72,
        newScore: 84,
        maxScore: 100,
        reason: "Awarded partial credit after rubric moderation review",
      },
    );

    expect(res.state).toBe("reevaluated");
    expect(res.previousScore).toBe(72);
    expect(res.newScore).toBe(84);
    expect(store.auditEvents[0].action).toBe("grade_reevaluated");
    expect(store.auditEvents[0].metadata.previousScore).toBe(72);
  });

  it("evaluates certificate eligibility consistently from a single source of truth", () => {
    const store = createStore();
    const before = evaluateCertificateEligibility(
      store,
      "usr-learner-1",
      "cloud-foundations",
    );
    expect(before.eligible).toBe(false);
    expect(before.reasons.length).toBe(2);

    store.lessonProgress.push(
      {
        userId: "usr-learner-1",
        courseId: "cloud-foundations",
        lessonId: "cld-l2",
        completedAt: new Date().toISOString(),
      },
      {
        userId: "usr-learner-1",
        courseId: "cloud-foundations",
        lessonId: "cld-l3",
        completedAt: new Date().toISOString(),
      },
    );
    store.attempts.set("usr-learner-1:cld-quiz-1", [
      {
        id: "att-pass",
        assessmentId: "cld-quiz-1",
        courseId: "cloud-foundations",
        userId: "usr-learner-1",
        attemptNumber: 1,
        status: "submitted",
        startedAt: new Date().toISOString(),
        submittedAt: new Date().toISOString(),
        expiresAt: new Date().toISOString(),
        totalQuestions: 3,
        scorePercent: 100,
        passed: true,
      },
    ]);

    const after = evaluateCertificateEligibility(
      store,
      "usr-learner-1",
      "cloud-foundations",
    );
    expect(after.eligible).toBe(true);
    expect(after.reasons).toEqual([]);
    expect(after.bestScore).toBe(100);
  });
});

describe("Stateful Course Publish Agent Workflow (/api/v1/agent)", () => {
  it("pauses at await_human_approval, idempotently deduplicates start, and finalizes once after approval", async () => {
    const store = createStore();
    const app = createApp({ store });
    const authorToken = await loginAs(
      app,
      "author@edusphere.local",
      "EduAuthor!2026",
    );
    const adminToken = await loginAs(
      app,
      "admin@edusphere.local",
      "EduAdmin!2026",
    );

    // Start workflow -> runs inspect_course -> check_compliance -> propose_publish -> paused
    const startRes = await request(app)
      .post("/api/v1/agent/workflows/course-publish")
      .set("Authorization", `Bearer ${authorToken}`)
      .send({
        courseId: "authoring-studio-draft",
        idempotencyKey: "publish-aut-110-v1",
      })
      .expect(201);

    const runId = startRes.body.data.runId as string;
    const approvalId = startRes.body.data.approvalId as string;
    expect(startRes.body.data.status).toBe("paused");
    expect(startRes.body.data.currentStep).toBe("await_human_approval");
    expect(approvalId).toBeTruthy();
    expect(store.courses.get("authoring-studio-draft")?.status).toBe("draft");

    // Duplicate trigger with same idempotencyKey returns existing runId
    const dupRes = await request(app)
      .post("/api/v1/agent/workflows/course-publish")
      .set("Authorization", `Bearer ${authorToken}`)
      .send({
        courseId: "authoring-studio-draft",
        idempotencyKey: "publish-aut-110-v1",
      })
      .expect(200);
    expect(dupRes.body.data.runId).toBe(runId);
    expect(dupRes.body.meta.deduplicated).toBe(true);

    // Resume while still pending stays paused
    const pendingRes = await request(app)
      .post(`/api/v1/agent/workflows/${runId}/resume`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
    expect(pendingRes.body.data.status).toBe("paused");

    // Admin approves the HITL record
    await request(app)
      .post(`/api/v1/ai/approvals/${approvalId}/decision`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ decision: "approved", decisionNote: "Ready to publish." })
      .expect(200);

    // Resume executes finalize and publishes course
    const doneRes = await request(app)
      .post(`/api/v1/agent/workflows/${runId}/resume`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
    expect(doneRes.body.data.status).toBe("completed");
    expect(doneRes.body.data.currentStep).toBe("finalize");
    expect(store.courses.get("authoring-studio-draft")?.status).toBe("published");

    // Retrying resume is idempotent (only one publish audit event)
    await request(app)
      .post(`/api/v1/agent/workflows/${runId}/resume`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
    const publishAudits = store.auditEvents.filter(
      (e) => e.action === "workflow_course_published",
    );
    expect(publishAudits.length).toBe(1);
  });

  it("transitions to rejected/escalate without publishing when reviewer rejects", async () => {
    const store = createStore();
    const app = createApp({ store });
    const authorToken = await loginAs(
      app,
      "author@edusphere.local",
      "EduAuthor!2026",
    );
    const adminToken = await loginAs(
      app,
      "admin@edusphere.local",
      "EduAdmin!2026",
    );

    const startRes = await request(app)
      .post("/api/v1/agent/workflows/course-publish")
      .set("Authorization", `Bearer ${authorToken}`)
      .send({
        courseId: "authoring-studio-draft",
        idempotencyKey: "publish-aut-110-reject",
      })
      .expect(201);

    const runId = startRes.body.data.runId as string;
    const approvalId = startRes.body.data.approvalId as string;

    await request(app)
      .post(`/api/v1/ai/approvals/${approvalId}/decision`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ decision: "rejected", decisionNote: "Needs final assessment." })
      .expect(200);

    const resumeRes = await request(app)
      .post(`/api/v1/agent/workflows/${runId}/resume`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);

    expect(resumeRes.body.data.status).toBe("rejected");
    expect(resumeRes.body.data.currentStep).toBe("escalate");
    expect(store.courses.get("authoring-studio-draft")?.status).toBe("draft");
  });

  it("stops cleanly via bounded maxIterations guard", async () => {
    const app = createApp();
    const authorToken = await loginAs(
      app,
      "author@edusphere.local",
      "EduAuthor!2026",
    );

    const startRes = await request(app)
      .post("/api/v1/agent/workflows/course-publish")
      .set("Authorization", `Bearer ${authorToken}`)
      .send({
        courseId: "authoring-studio-draft",
        idempotencyKey: "publish-max-iter-1",
        maxIterations: 2, // stops before node 3
      })
      .expect(201);

    expect(startRes.body.data.status).toBe("escalated");
    expect(startRes.body.data.error).toContain("MAX_ITERATIONS_EXCEEDED");
  });
});
