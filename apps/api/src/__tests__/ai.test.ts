import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app";

describe("LLM Orchestration API (/api/v1/ai)", () => {
  it("returns structured grounded mock answer with citations and promptVersion", async () => {
    const app = createApp({
      configOverrides: { aiEnabled: true, aiProvider: "mock" },
    });

    const statusRes = await request(app).get("/api/v1/ai/status").expect(200);
    expect(statusRes.body.data.enabled).toBe(true);
    expect(statusRes.body.data.provider).toBe("mock");

    const assistRes = await request(app)
      .post("/api/v1/ai/assist")
      .send({
        prompt: "Summarize stateless services for horizontal scaling",
        surface: "lesson",
        courseId: "cloud-foundations",
        lessonId: "cld-l1",
      })
      .expect(200);

    expect(assistRes.body.data.provider).toBe("mock");
    expect(assistRes.body.data.promptVersion).toBe("lesson-tutor-v1.0");
    expect(assistRes.body.data.citations.length).toBeGreaterThan(0);
    expect(assistRes.body.data.answer).toContain("Stateless Services");
  });

  it("degrades safely with 503 AI_DISABLED while core LMS routes stay healthy", async () => {
    const app = createApp({
      configOverrides: { aiEnabled: false },
    });

    const statusRes = await request(app).get("/api/v1/ai/status").expect(200);
    expect(statusRes.body.data.enabled).toBe(false);

    const assistRes = await request(app)
      .post("/api/v1/ai/assist")
      .send({ prompt: "Help me study", surface: "dashboard" })
      .expect(503);
    expect(assistRes.body.error.code).toBe("AI_DISABLED");

    // Core LMS catalog and health remain unaffected
    await request(app).get("/health").expect(200);
    await request(app).get("/api/v1/courses").expect(200);
  });

  it("validates AI prompt input with 400 on invalid request", async () => {
    const app = createApp();
    const res = await request(app)
      .post("/api/v1/ai/assist")
      .send({ prompt: "hi" })
      .expect(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});
