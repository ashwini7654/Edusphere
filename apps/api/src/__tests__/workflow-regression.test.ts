import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app";
import { createStore } from "../lib/store";
import {
  assertDeadlineNotPassed,
  executeIdempotent,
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

describe("Learning workflow & Capstone security invariant regressions", () => {
  it("enforces deterministic MCQ grading, pass/fail boundary, and immutable submitted scores", async () => {
    const app = createApp();
    const token = await loginAs(app, "learner@edusphere.local", "EduLearner!2026");

    // Attempt 1: 2 of 3 correct = 67% (< 70% threshold -> passed: false)
    const att1 = await request(app)
      .post("/api/v1/assessments/cld-quiz-1/attempts")
      .set("Authorization", `Bearer ${token}`)
      .expect(201);

    const sub1 = await request(app)
      .post(`/api/v1/assessments/cld-quiz-1/attempts/${att1.body.data.id}/submit`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        answers: { q1: "b", q2: "a", q3: "a" },
        // Tampering attempt: client tries to inject scorePercent / passed
        scorePercent: 100,
        passed: true,
      })
      .expect(200);

    expect(sub1.body.data.scorePercent).toBe(67);
    expect(sub1.body.data.passed).toBe(false);

    // Re-submitting the same attempt cannot alter its immutable score (409)
    const tamperRes = await request(app)
      .post(`/api/v1/assessments/cld-quiz-1/attempts/${att1.body.data.id}/submit`)
      .set("Authorization", `Bearer ${token}`)
      .send({ answers: { q1: "b", q2: "a", q3: "b" } })
      .expect(409);
    expect(tamperRes.body.error.code).toBe("ATTEMPT_ALREADY_SUBMITTED");

    // Attempt 2: 3 of 3 correct = 100% (>= 70% -> passed: true)
    const att2 = await request(app)
      .post("/api/v1/assessments/cld-quiz-1/attempts")
      .set("Authorization", `Bearer ${token}`)
      .expect(201);
    const sub2 = await request(app)
      .post(`/api/v1/assessments/cld-quiz-1/attempts/${att2.body.data.id}/submit`)
      .set("Authorization", `Bearer ${token}`)
      .send({ answers: { q1: "b", q2: "a", q3: "b" } })
      .expect(200);
    expect(sub2.body.data.scorePercent).toBe(100);
    expect(sub2.body.data.passed).toBe(true);
  });

  it("blocks prerequisite bypass (409) without mutating stored lesson progress", async () => {
    const store = createStore();
    const app = createApp({ store });
    const token = await loginAs(app, "learner@edusphere.local", "EduLearner!2026");

    const before = await request(app)
      .get("/api/v1/progress/cloud-foundations")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    expect(before.body.data.completedCount).toBe(1);

    // cld-l3 requires cld-l2
    const bypass = await request(app)
      .post("/api/v1/progress/complete")
      .set("Authorization", `Bearer ${token}`)
      .send({ courseId: "cloud-foundations", lessonId: "cld-l3" })
      .expect(409);
    expect(bypass.body.error.code).toBe("PREREQUISITE_NOT_MET");

    const after = await request(app)
      .get("/api/v1/progress/cloud-foundations")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    expect(after.body.data.completedCount).toBe(1);
    expect(after.body.data.completedLessonIds).toEqual(["cld-l1"]);
  });

  it("enforces attempt limits (409), hard deadlines (409), duplicate enrollment (409), and idempotent submit", async () => {
    const app = createApp();
    const token = await loginAs(app, "learner@edusphere.local", "EduLearner!2026");

    // Duplicate enrollment
    const dupEnroll = await request(app)
      .post("/api/v1/enrollments")
      .set("Authorization", `Bearer ${token}`)
      .send({ courseId: "cloud-foundations" })
      .expect(409);
    expect(dupEnroll.body.error.code).toBe("ALREADY_ENROLLED");

    // Deadline enforcement
    expect(() =>
      assertDeadlineNotPassed(
        "2026-12-01T00:00:00.000Z",
        "2026-12-24T00:00:00.000Z",
        false,
      ),
    ).toThrowError(/deadline/i);

    // Idempotent submission helper never increments attempt counter twice
    const idempCache = new Map<string, unknown>();
    let attemptCounter = 0;
    const s1 = executeIdempotent(idempCache, "sub-key-99", () => {
      attemptCounter += 1;
      return { attemptNumber: attemptCounter, scorePercent: 90 };
    });
    const s2 = executeIdempotent(idempCache, "sub-key-99", () => {
      attemptCounter += 1;
      return { attemptNumber: attemptCounter, scorePercent: 10 };
    });
    expect(attemptCounter).toBe(1);
    expect(s1.result).toEqual(s2.result);
    expect(s2.deduplicated).toBe(true);

    // Attempt cap (maxAttempts = 2)
    for (let i = 0; i < 2; i += 1) {
      const att = await request(app)
        .post("/api/v1/assessments/cld-quiz-1/attempts")
        .set("Authorization", `Bearer ${token}`)
        .expect(201);
      await request(app)
        .post(`/api/v1/assessments/cld-quiz-1/attempts/${att.body.data.id}/submit`)
        .set("Authorization", `Bearer ${token}`)
        .send({ answers: { q1: "b" } })
        .expect(200);
    }

    const thirdAttempt = await request(app)
      .post("/api/v1/assessments/cld-quiz-1/attempts")
      .set("Authorization", `Bearer ${token}`)
      .expect(409);
    expect(thirdAttempt.body.error.code).toBe("ATTEMPT_LIMIT_REACHED");
  });

  it("prevents certificate forgery when payload fields are spoofed (409 NOT_ELIGIBLE)", async () => {
    const app = createApp();
    const token = await loginAs(app, "learner@edusphere.local", "EduLearner!2026");

    const forgeRes = await request(app)
      .post("/api/v1/certificates/issue")
      .set("Authorization", `Bearer ${token}`)
      .send({
        courseId: "cloud-foundations",
        eligible: true,
        scorePercent: 100,
        passed: true,
      })
      .expect(409);

    expect(forgeRes.body.error.code).toBe("NOT_ELIGIBLE");
  });
});
