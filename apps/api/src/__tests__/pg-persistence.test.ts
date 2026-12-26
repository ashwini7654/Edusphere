import { describe, expect, it, vi } from "vitest";
import { PgPersistenceService } from "../db/pgPersistence";
import type { DatabasePool } from "../db/pool";

function createMockDb(
  handler: (sql: string, params?: unknown[]) => { rows: Record<string, unknown>[] },
): { db: DatabasePool; queries: Array<{ sql: string; params?: unknown[] }>; released: { count: number } } {
  const queries: Array<{ sql: string; params?: unknown[] }> = [];
  const released = { count: 0 };

  const client = {
    query: vi.fn(async (sql: string, params?: unknown[]) => {
      queries.push({ sql: sql.trim(), params });
      if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") {
        return { rows: [] };
      }
      return handler(sql, params);
    }),
    release: vi.fn(() => {
      released.count += 1;
    }),
  };

  const pool = {
    connect: vi.fn(async () => client),
    query: vi.fn(async (sql: string, params?: unknown[]) => {
      queries.push({ sql: sql.trim(), params });
      return handler(sql, params);
    }),
  };

  const db = {
    isConfigured: true,
    getPool: () => pool,
  } as unknown as DatabasePool;

  return { db, queries, released };
}

describe("PgPersistenceService (Transactional Security Invariants)", () => {
  it("enforces sequential lesson unlock inside BEGIN/COMMIT and rolls back on unmet prerequisites", async () => {
    const { db, queries, released } = createMockDb((sql) => {
      if (sql.includes("FROM enrollments")) return { rows: [{ id: "enr-1" }] };
      if (sql.includes("FROM lessons")) return { rows: [{ id: "les-2" }] };
      if (sql.includes("FROM lesson_prerequisites")) return { rows: [{ missing_id: "les-1" }] };
      return { rows: [] };
    });

    const svc = new PgPersistenceService(db);
    await expect(
      svc.completeLessonTx({
        tenantId: "tenant-1",
        userId: "u-learner",
        courseId: "crs-1",
        lessonId: "les-2",
      }),
    ).rejects.toMatchObject({ code: "PREREQUISITE_NOT_MET" });

    expect(queries[0].sql).toBe("BEGIN");
    expect(queries.some((q) => q.sql === "ROLLBACK")).toBe(true);
    expect(released.count).toBe(1);
  });

  it("locks assessment row FOR UPDATE and enforces max_attempts", async () => {
    const { db, queries } = createMockDb((sql) => {
      if (sql.includes("FROM assessments")) {
        return { rows: [{ id: "asmt-1", course_id: "crs-1", max_attempts: 2, duration_minutes: 30 }] };
      }
      if (sql.includes("COUNT(*)")) return { rows: [{ cnt: 2 }] };
      return { rows: [] };
    });

    const svc = new PgPersistenceService(db);
    await expect(
      svc.startAttemptTx({
        tenantId: "tenant-1",
        assessmentId: "asmt-1",
        userId: "u-learner",
      }),
    ).rejects.toMatchObject({ code: "ATTEMPT_LIMIT_REACHED" });

    expect(queries.some((q) => q.sql.includes("FOR UPDATE"))).toBe(true);
    expect(queries.some((q) => q.sql === "ROLLBACK")).toBe(true);
  });

  it("rejects re-submitting an already submitted attempt", async () => {
    const { db } = createMockDb((sql) => {
      if (sql.includes("FROM assessment_attempts")) {
        return { rows: [{ id: "att-1", user_id: "u-learner", status: "submitted" }] };
      }
      return { rows: [] };
    });

    const svc = new PgPersistenceService(db);
    await expect(
      svc.submitAttemptTx({
        attemptId: "att-1",
        userId: "u-learner",
        answers: { q1: "b" },
        scorePercent: 100,
        passed: true,
      }),
    ).rejects.toMatchObject({ code: "ATTEMPT_ALREADY_SUBMITTED" });
  });

  it("issues certificate inside transaction only when lessons & assessments pass", async () => {
    const { db, queries } = createMockDb((sql) => {
      if (sql.includes("FROM certificates")) return { rows: [] };
      if (sql.includes("total_lessons")) return { rows: [{ total_lessons: 3, completed_lessons: 3 }] };
      if (sql.includes("FROM assessments a")) return { rows: [{ id: "asmt-1", best_score: 90, has_passed: true }] };
      return { rows: [] };
    });

    const svc = new PgPersistenceService(db);
    const cert = await svc.issueCertificateTx({
      tenantId: "tenant-1",
      userId: "u-learner",
      courseId: "crs-1",
      courseCode: "CLD-101",
    });

    expect(cert.verificationCode).toMatch(/^EDU-CLD101-/);
    expect(cert.scorePercent).toBe(90);
    expect(queries.some((q) => q.sql === "COMMIT")).toBe(true);
  });
});
