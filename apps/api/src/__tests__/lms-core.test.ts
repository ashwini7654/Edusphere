import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app";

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

describe("Core LMS REST API invariants & workflows", () => {
  it("lists/filters courses and blocks learner course creation with 403", async () => {
    const app = createApp();
    const learnerToken = await loginAs(app, "learner@edusphere.local", "EduLearner!2026");
    const authorToken = await loginAs(app, "author@edusphere.local", "EduAuthor!2026");

    // Public catalog excludes drafts
    const catalogRes = await request(app).get("/api/v1/courses?limit=10").expect(200);
    expect(catalogRes.body.data.every((c: { status: string }) => c.status === "published")).toBe(true);
    expect(catalogRes.body.meta.pagination.total).toBe(3);

    // Learner cannot create a course
    await request(app)
      .post("/api/v1/courses")
      .set("Authorization", `Bearer ${learnerToken}`)
      .send({
        code: "HCK-999",
        title: "Unauthorized Course",
        category: "Security",
        difficulty: "Beginner",
        durationHours: 4,
        summary: "Attempted unauthorized course creation.",
      })
      .expect(403);

    // Author can create and publish
    const createRes = await request(app)
      .post("/api/v1/courses")
      .set("Authorization", `Bearer ${authorToken}`)
      .send({
        code: "OPS-210",
        title: "Distributed Observability Lab",
        category: "Cloud & Infrastructure",
        difficulty: "Intermediate",
        durationHours: 10,
        summary: "Practical tracing, structured logs, and SLO dashboards.",
      })
      .expect(201);
    const createdId = createRes.body.data.id as string;

    const pubRes = await request(app)
      .patch(`/api/v1/courses/${createdId}/status`)
      .set("Authorization", `Bearer ${authorToken}`)
      .send({ status: "published" })
      .expect(200);
    expect(pubRes.body.data.status).toBe("published");
  });

  it("enforces duplicate enrollment (409) and lesson prerequisite order (409)", async () => {
    const app = createApp();
    const learnerToken = await loginAs(app, "learner@edusphere.local", "EduLearner!2026");

    // Already enrolled in cloud-foundations
    const dupRes = await request(app)
      .post("/api/v1/enrollments")
      .set("Authorization", `Bearer ${learnerToken}`)
      .send({ courseId: "cloud-foundations" })
      .expect(409);
    expect(dupRes.body.error.code).toBe("ALREADY_ENROLLED");

    // cld-l3 requires cld-l2 -> must fail with 409
    const skipRes = await request(app)
      .post("/api/v1/progress/complete")
      .set("Authorization", `Bearer ${learnerToken}`)
      .send({ courseId: "cloud-foundations", lessonId: "cld-l3" })
      .expect(409);
    expect(skipRes.body.error.code).toBe("PREREQUISITE_NOT_MET");

    // Completing cld-l2 then cld-l3 succeeds
    await request(app)
      .post("/api/v1/progress/complete")
      .set("Authorization", `Bearer ${learnerToken}`)
      .send({ courseId: "cloud-foundations", lessonId: "cld-l2" })
      .expect(200);
    const finalProg = await request(app)
      .post("/api/v1/progress/complete")
      .set("Authorization", `Bearer ${learnerToken}`)
      .send({ courseId: "cloud-foundations", lessonId: "cld-l3" })
      .expect(200);
    expect(finalProg.body.data.progressPercent).toBe(100);
  });

  it("never leaks answer keys, enforces attempt limit (409), and grades deterministically", async () => {
    const app = createApp();
    const learnerToken = await loginAs(app, "learner@edusphere.local", "EduLearner!2026");

    const asmtRes = await request(app)
      .get("/api/v1/assessments/cld-quiz-1")
      .set("Authorization", `Bearer ${learnerToken}`)
      .expect(200);

    for (const q of asmtRes.body.data.questions) {
      expect(q.correctOptionId).toBeUndefined();
    }

    // Attempt 1 (all correct -> 100%)
    const att1 = await request(app)
      .post("/api/v1/assessments/cld-quiz-1/attempts")
      .set("Authorization", `Bearer ${learnerToken}`)
      .expect(201);
    const sub1 = await request(app)
      .post(`/api/v1/assessments/cld-quiz-1/attempts/${att1.body.data.id}/submit`)
      .set("Authorization", `Bearer ${learnerToken}`)
      .send({ answers: { q1: "b", q2: "a", q3: "b" } })
      .expect(200);
    expect(sub1.body.data.scorePercent).toBe(100);
    expect(sub1.body.data.passed).toBe(true);

    // Attempt 2
    const att2 = await request(app)
      .post("/api/v1/assessments/cld-quiz-1/attempts")
      .set("Authorization", `Bearer ${learnerToken}`)
      .expect(201);
    await request(app)
      .post(`/api/v1/assessments/cld-quiz-1/attempts/${att2.body.data.id}/submit`)
      .set("Authorization", `Bearer ${learnerToken}`)
      .send({ answers: { q1: "a", q2: "a", q3: "a" } })
      .expect(200);

    // Attempt 3 exceeds maxAttempts (2) -> 409
    const att3 = await request(app)
      .post("/api/v1/assessments/cld-quiz-1/attempts")
      .set("Authorization", `Bearer ${learnerToken}`)
      .expect(409);
    expect(att3.body.error.code).toBe("ATTEMPT_LIMIT_REACHED");
  });

  it("blocks ineligible certificates (409), issues eligible ones, and verifies publicly", async () => {
    const app = createApp();
    const learnerToken = await loginAs(app, "learner@edusphere.local", "EduLearner!2026");

    // Ineligible before finishing lessons & quiz
    const early = await request(app)
      .post("/api/v1/certificates/issue")
      .set("Authorization", `Bearer ${learnerToken}`)
      .send({ courseId: "cloud-foundations" })
      .expect(409);
    expect(early.body.error.code).toBe("NOT_ELIGIBLE");

    // Finish lessons cld-l2, cld-l3 and pass quiz
    await request(app)
      .post("/api/v1/progress/complete")
      .set("Authorization", `Bearer ${learnerToken}`)
      .send({ courseId: "cloud-foundations", lessonId: "cld-l2" })
      .expect(200);
    await request(app)
      .post("/api/v1/progress/complete")
      .set("Authorization", `Bearer ${learnerToken}`)
      .send({ courseId: "cloud-foundations", lessonId: "cld-l3" })
      .expect(200);
    const att = await request(app)
      .post("/api/v1/assessments/cld-quiz-1/attempts")
      .set("Authorization", `Bearer ${learnerToken}`)
      .expect(201);
    await request(app)
      .post(`/api/v1/assessments/cld-quiz-1/attempts/${att.body.data.id}/submit`)
      .set("Authorization", `Bearer ${learnerToken}`)
      .send({ answers: { q1: "b", q2: "a", q3: "b" } })
      .expect(200);

    // Now issuance succeeds
    const issued = await request(app)
      .post("/api/v1/certificates/issue")
      .set("Authorization", `Bearer ${learnerToken}`)
      .send({ courseId: "cloud-foundations" })
      .expect(201);
    const code = issued.body.data.verificationCode as string;

    // Public verification endpoint requires no auth
    const verifyRes = await request(app)
      .get(`/api/v1/certificates/verify/${code}`)
      .expect(200);
    expect(verifyRes.body.data.valid).toBe(true);
    expect(verifyRes.body.data.courseCode).toBe("CLD-101");
  });

  it("handles assignment submission, RBAC queue access, grading, and notifications", async () => {
    const app = createApp();
    const learnerToken = await loginAs(app, "learner@edusphere.local", "EduLearner!2026");
    const assessorToken = await loginAs(app, "assessor@edusphere.local", "EduAssessor!2026");

    // Learner submits assignment
    const subRes = await request(app)
      .post("/api/v1/assignments/cld-asg-1/submissions")
      .set("Authorization", `Bearer ${learnerToken}`)
      .send({
        submissionText:
          "Resilience blueprint memo covering circuit breakers, retries, and graceful AI outage degradation.",
        fileName: "resilience-blueprint.pdf",
        fileType: "application/pdf",
        fileSizeMb: 2.1,
      })
      .expect(201);

    // Learner cannot view assessor queue
    await request(app)
      .get("/api/v1/assignments/submissions/queue")
      .set("Authorization", `Bearer ${learnerToken}`)
      .expect(403);

    // Assessor lists queue and grades submission
    const queueRes = await request(app)
      .get("/api/v1/assignments/submissions/queue")
      .set("Authorization", `Bearer ${assessorToken}`)
      .expect(200);
    expect(queueRes.body.data.length).toBeGreaterThanOrEqual(2);

    const gradeRes = await request(app)
      .post(`/api/v1/assignments/submissions/${subRes.body.data.id}/grade`)
      .set("Authorization", `Bearer ${assessorToken}`)
      .send({
        rubricScores: [
          { criterionId: "rub-1", pointsAwarded: 28 },
          { criterionId: "rub-2", pointsAwarded: 32 },
        ],
        feedback: "Solid failure mode analysis and retry safety details.",
        status: "graded",
      })
      .expect(200);
    expect(gradeRes.body.data.totalScore).toBe(60);

    // Learner receives grade notification and can mark it read
    const ntfRes = await request(app)
      .get("/api/v1/notifications")
      .set("Authorization", `Bearer ${learnerToken}`)
      .expect(200);
    const firstUnread = ntfRes.body.data.find((n: { read: boolean }) => !n.read);
    expect(firstUnread).toBeTruthy();

    await request(app)
      .patch(`/api/v1/notifications/${firstUnread.id}/read`)
      .set("Authorization", `Bearer ${learnerToken}`)
      .expect(200);
  });
});
