import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app";

describe("Observability, health probes & metrics", () => {
  it("returns structured /health and /ready payloads including degraded AI status", async () => {
    const healthyApp = createApp({
      configOverrides: { aiEnabled: true, aiProvider: "mock" },
    });

    const healthRes = await request(healthyApp).get("/health").expect(200);
    expect(healthRes.body.status).toBe("ok");
    expect(healthRes.body.service).toBe("edusphere-api");

    const readyRes = await request(healthyApp).get("/ready").expect(200);
    expect(readyRes.body.status).toBe("ready");
    expect(readyRes.body.checks.ai).toBe("available");

    const degradedApp = createApp({
      configOverrides: { aiEnabled: false },
    });
    const degradedReady = await request(degradedApp).get("/ready").expect(200);
    expect(degradedReady.body.status).toBe("degraded");
    expect(degradedReady.body.checks.ai).toBe("disabled_degraded");
  });

  it("increments /api/v1/metrics JSON counters without leaking raw prompts or auth tokens", async () => {
    const app = createApp();
    const secretPrompt = "PRIVATE_PROMPT_TEXT_DO_NOT_LEAK_7788";

    await request(app).get("/api/v1/courses").expect(200);
    await request(app)
      .post("/api/v1/ai/assist")
      .set("Authorization", "Bearer fake-jwt-token-xyz")
      .send({ prompt: `Explain scaling ${secretPrompt}`, surface: "lesson" })
      .expect(200);

    // Trigger a 404 to test 4xx counter
    await request(app).get("/api/v1/nonexistent-route").expect(404);

    const metricsRes = await request(app).get("/api/v1/metrics").expect(200);
    const data = metricsRes.body.data;
    expect(data.http.requestsTotal).toBeGreaterThanOrEqual(3);
    expect(data.http.errors4xx).toBeGreaterThanOrEqual(1);
    expect(data.ai.requestsTotal).toBe(1);
    expect(data.ai.estimatedTokensTotal).toBeGreaterThan(0);

    const serialized = JSON.stringify(metricsRes.body);
    expect(serialized).not.toContain(secretPrompt);
    expect(serialized).not.toContain("fake-jwt-token-xyz");
  });

  it("exports Prometheus text format when ?format=prometheus or Accept: text/plain is used", async () => {
    const app = createApp();
    await request(app).get("/api/v1/courses").expect(200);

    const promQueryRes = await request(app)
      .get("/api/v1/metrics?format=prometheus")
      .expect(200);
    expect(promQueryRes.headers["content-type"]).toContain("text/plain");
    expect(promQueryRes.text).toContain("edusphere_http_requests_total");
    expect(promQueryRes.text).toContain("edusphere_ai_requests_total");
    expect(promQueryRes.text).toContain("edusphere_http_request_duration_ms_p95");

    const promHeaderRes = await request(app)
      .get("/metrics")
      .set("Accept", "text/plain")
      .expect(200);
    expect(promHeaderRes.text).toContain("edusphere_http_requests_total");
  });
});
