import { describe, expect, it } from "vitest";
import {
  QUEUE_NAMES,
  enqueueIdempotentJob,
  listFailedJobs,
  recordFailedJob,
} from "../jobs/queues";
import { processJob } from "../worker";

describe("BullMQ Queues & Worker", () => {
  it("falls back cleanly when REDIS_URL is unset and preserves idempotency key", async () => {
    const prev = process.env.REDIS_URL;
    delete process.env.REDIS_URL;
    try {
      const ack = await enqueueIdempotentJob(
        QUEUE_NAMES.AI_REINDEX,
        "reindex-course",
        { courseId: "crs-cloud-101" },
        "reindex:crs-cloud-101:v1",
      );
      expect(ack).toEqual({
        queued: true,
        mode: "in_memory_fallback",
        jobId: "reindex:crs-cloud-101:v1",
      });
    } finally {
      if (prev !== undefined) process.env.REDIS_URL = prev;
    }
  });

  it("processes jobs deterministically and records failed jobs for recovery", async () => {
    const result = await processJob(QUEUE_NAMES.ANALYTICS_REFRESH, {
      id: "job-1",
      name: "refresh-cohort",
      data: { cohortId: "c-1" },
    });
    expect(result.ok).toBe(true);

    recordFailedJob({
      queue: QUEUE_NAMES.CSV_IMPORT,
      jobId: "job-fail-1",
      name: "import-roster",
      error: "Malformed CSV header",
      attemptsMade: 3,
      failedAt: new Date().toISOString(),
    });
    const failed = listFailedJobs();
    expect(failed.some((f) => f.jobId === "job-fail-1")).toBe(true);
  });
});
