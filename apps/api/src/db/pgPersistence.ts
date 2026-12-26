import crypto from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { conflict, forbidden, notFound } from "../lib/errors";
import type { DatabasePool } from "./pool";

export interface TxClient {
  query: (text: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }>;
}

/**
 * Transactional PostgreSQL persistence layer enforcing EduSphere's
 * 4 Capstone Security Invariants with row-level locks (`FOR UPDATE`).
 */
export class PgPersistenceService {
  constructor(private readonly db: DatabasePool) {}

  get enabled(): boolean {
    return this.db.isConfigured;
  }

  async withTransaction<T>(fn: (client: TxClient) => Promise<T>): Promise<T> {
    const pool: Pool = this.db.getPool();
    const client: PoolClient = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await fn(client);
      await client.query("COMMIT");
      return result;
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Invariant 1: Sequential lesson unlock enforced in PostgreSQL transaction.
   * Locks enrollment row, verifies all prerequisite lessons are completed, and
   * records progress idempotently.
   */
  async completeLessonTx(input: {
    tenantId: string;
    userId: string;
    courseId: string;
    lessonId: string;
  }): Promise<{ completed: true; lessonId: string; courseId: string }> {
    return this.withTransaction(async (client) => {
      const enrolled = await client.query(
        `SELECT id FROM enrollments
         WHERE tenant_id = $1 AND user_id = $2 AND course_id = $3 AND status = 'active'
         FOR UPDATE`,
        [input.tenantId, input.userId, input.courseId],
      );
      if (enrolled.rows.length === 0) {
        throw forbidden("NOT_ENROLLED", "You must be enrolled in this course to complete lessons");
      }

      const lessonRes = await client.query(
        `SELECT id FROM lessons WHERE id = $1 AND course_id = $2`,
        [input.lessonId, input.courseId],
      );
      if (lessonRes.rows.length === 0) {
        throw notFound("LESSON_NOT_FOUND", `Lesson "${input.lessonId}" not found in course`);
      }

      const missingPrereqs = await client.query(
        `SELECT lp_req.prerequisite_lesson_id AS missing_id
         FROM lesson_prerequisites lp_req
         WHERE lp_req.lesson_id = $1
           AND NOT EXISTS (
             SELECT 1 FROM lesson_progress lp
             WHERE lp.user_id = $2 AND lp.course_id = $3 AND lp.lesson_id = lp_req.prerequisite_lesson_id
           )`,
        [input.lessonId, input.userId, input.courseId],
      );

      if (missingPrereqs.rows.length > 0) {
        throw conflict(
          "PREREQUISITE_NOT_MET",
          "Complete all prerequisite lessons before marking this lesson complete",
          {
            missingPrerequisiteLessonIds: missingPrereqs.rows.map((r) => String(r.missing_id)),
          },
        );
      }

      await client.query(
        `INSERT INTO lesson_progress (id, tenant_id, user_id, course_id, lesson_id, completed_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (user_id, lesson_id) DO NOTHING`,
        [`lp-${crypto.randomUUID().slice(0, 8)}`, input.tenantId, input.userId, input.courseId, input.lessonId],
      );

      return { completed: true, lessonId: input.lessonId, courseId: input.courseId };
    });
  }

  /**
   * Invariant 2: Attempt limit & idempotency enforced via row lock on `assessments`.
   */
  async startAttemptTx(input: {
    tenantId: string;
    assessmentId: string;
    userId: string;
    idempotencyKey?: string;
  }): Promise<{ attemptId: string; attemptNumber: number; deduplicated: boolean }> {
    return this.withTransaction(async (client) => {
      const assessmentRes = await client.query(
        `SELECT id, course_id, max_attempts, duration_minutes
         FROM assessments
         WHERE id = $1 AND tenant_id = $2
         FOR UPDATE`,
        [input.assessmentId, input.tenantId],
      );
      if (assessmentRes.rows.length === 0) {
        throw notFound("ASSESSMENT_NOT_FOUND", `Assessment "${input.assessmentId}" not found`);
      }
      const assessment = assessmentRes.rows[0];
      const maxAttempts = Number(assessment.max_attempts);
      const durationMinutes = Number(assessment.duration_minutes);

      if (input.idempotencyKey) {
        const existing = await client.query(
          `SELECT id, attempt_number FROM assessment_attempts
           WHERE assessment_id = $1 AND user_id = $2 AND idempotency_key = $3`,
          [input.assessmentId, input.userId, input.idempotencyKey],
        );
        if (existing.rows.length > 0) {
          return {
            attemptId: String(existing.rows[0].id),
            attemptNumber: Number(existing.rows[0].attempt_number),
            deduplicated: true,
          };
        }
      }

      const countRes = await client.query(
        `SELECT COUNT(*)::int AS cnt FROM assessment_attempts
         WHERE assessment_id = $1 AND user_id = $2`,
        [input.assessmentId, input.userId],
      );
      const used = Number(countRes.rows[0]?.cnt ?? 0);
      if (used >= maxAttempts) {
        throw conflict("ATTEMPT_LIMIT_REACHED", `Maximum attempts (${maxAttempts}) reached`);
      }

      const attemptId = `att-${crypto.randomUUID().slice(0, 8)}`;
      const attemptNumber = used + 1;
      await client.query(
        `INSERT INTO assessment_attempts (
           id, tenant_id, assessment_id, course_id, user_id, attempt_number,
           status, idempotency_key, started_at, expires_at
         ) VALUES ($1, $2, $3, $4, $5, $6, 'in_progress', $7, NOW(), NOW() + ($8 || ' minutes')::interval)`,
        [
          attemptId,
          input.tenantId,
          input.assessmentId,
          String(assessment.course_id),
          input.userId,
          attemptNumber,
          input.idempotencyKey ?? null,
          String(durationMinutes),
        ],
      );

      return { attemptId, attemptNumber, deduplicated: false };
    });
  }

  /**
   * Invariant 3: Immutable submitted attempts & server-side grading update.
   */
  async submitAttemptTx(input: {
    attemptId: string;
    userId: string;
    answers: Record<string, string>;
    scorePercent: number;
    passed: boolean;
  }): Promise<{ attemptId: string; status: "submitted"; scorePercent: number; passed: boolean }> {
    return this.withTransaction(async (client) => {
      const attemptRes = await client.query(
        `SELECT id, user_id, status FROM assessment_attempts WHERE id = $1 FOR UPDATE`,
        [input.attemptId],
      );
      if (attemptRes.rows.length === 0) {
        throw notFound("ATTEMPT_NOT_FOUND", `Attempt "${input.attemptId}" not found`);
      }
      const row = attemptRes.rows[0];
      if (String(row.user_id) !== input.userId) {
        throw forbidden("FORBIDDEN", "Cannot submit another learner's attempt");
      }
      if (String(row.status) === "submitted") {
        throw conflict("ATTEMPT_ALREADY_SUBMITTED", "Submitted attempts are immutable");
      }

      await client.query(
        `UPDATE assessment_attempts
         SET status = 'submitted', answers = $2::jsonb, score_percent = $3, passed = $4, submitted_at = NOW()
         WHERE id = $1`,
        [input.attemptId, JSON.stringify(input.answers), input.scorePercent, input.passed],
      );

      return {
        attemptId: input.attemptId,
        status: "submitted",
        scorePercent: input.scorePercent,
        passed: input.passed,
      };
    });
  }

  /**
   * Invariant 4: Server-side certificate eligibility verification & issuance.
   */
  async issueCertificateTx(input: {
    tenantId: string;
    userId: string;
    courseId: string;
    courseCode: string;
  }): Promise<{ certificateId: string; verificationCode: string; scorePercent: number }> {
    return this.withTransaction(async (client) => {
      const existing = await client.query(
        `SELECT id, verification_code, score_percent FROM certificates
         WHERE user_id = $1 AND course_id = $2 AND status = 'issued'`,
        [input.userId, input.courseId],
      );
      if (existing.rows.length > 0) {
        return {
          certificateId: String(existing.rows[0].id),
          verificationCode: String(existing.rows[0].verification_code),
          scorePercent: Number(existing.rows[0].score_percent),
        };
      }

      const lessonStats = await client.query(
        `SELECT
           (SELECT COUNT(*)::int FROM lessons WHERE course_id = $1) AS total_lessons,
           (SELECT COUNT(*)::int FROM lesson_progress WHERE user_id = $2 AND course_id = $1) AS completed_lessons`,
        [input.courseId, input.userId],
      );
      const totalLessons = Number(lessonStats.rows[0]?.total_lessons ?? 0);
      const completedLessons = Number(lessonStats.rows[0]?.completed_lessons ?? 0);
      if (totalLessons === 0 || completedLessons < totalLessons) {
        throw conflict("NOT_ELIGIBLE", "All course lessons must be completed before certificate issuance");
      }

      const assessmentStats = await client.query(
        `SELECT a.id,
           COALESCE(MAX(aa.score_percent), 0)::int AS best_score,
           BOOL_OR(COALESCE(aa.passed, FALSE)) AS has_passed
         FROM assessments a
         LEFT JOIN assessment_attempts aa
           ON aa.assessment_id = a.id AND aa.user_id = $2 AND aa.status = 'submitted'
         WHERE a.course_id = $1
         GROUP BY a.id`,
        [input.courseId, input.userId],
      );

      const allPassed =
        assessmentStats.rows.length === 0 ||
        assessmentStats.rows.every((r) => Boolean(r.has_passed));
      if (!allPassed) {
        throw conflict("NOT_ELIGIBLE", "All required assessments must be passed before certificate issuance");
      }

      const bestScore =
        assessmentStats.rows.length === 0
          ? 100
          : Math.max(...assessmentStats.rows.map((r) => Number(r.best_score)));

      const certId = `cert-${crypto.randomUUID().slice(0, 8)}`;
      const codePart = crypto.randomBytes(3).toString("hex").toUpperCase();
      const verificationCode = `EDU-${input.courseCode.replace(/[^A-Z0-9]/g, "")}-${codePart}`;

      await client.query(
        `INSERT INTO certificates (
           id, tenant_id, user_id, course_id, verification_code, score_percent, status, issued_at
         ) VALUES ($1, $2, $3, $4, $5, $6, 'issued', NOW())`,
        [certId, input.tenantId, input.userId, input.courseId, verificationCode, bestScore],
      );

      return { certificateId: certId, verificationCode, scorePercent: bestScore };
    });
  }

  /** Persist AI request metadata (without sensitive content) for auditability. */
  async logAiRequest(input: {
    tenantId: string;
    userId: string;
    requestId: string;
    provider: string;
    model: string;
    promptVersion: string;
    status: "ok" | "fallback" | "error";
    latencyMs: number;
  }): Promise<void> {
    if (!this.enabled) return;
    await this.db.getPool().query(
      `INSERT INTO audit_logs (id, tenant_id, actor_user_id, action, resource_type, resource_id, metadata, created_at)
       VALUES ($1, $2, $3, 'ai.assist', 'ai_request', $4, $5::jsonb, NOW())`,
      [
        `aud-${crypto.randomUUID().slice(0, 8)}`,
        input.tenantId,
        input.userId,
        input.requestId,
        JSON.stringify({
          provider: input.provider,
          model: input.model,
          promptVersion: input.promptVersion,
          status: input.status,
          latencyMs: input.latencyMs,
        }),
      ],
    );
  }
}
