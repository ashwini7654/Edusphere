import crypto from "node:crypto";
import { conflict, notFound } from "../../lib/errors";
import {
  assertAssessmentEligibility,
  assertAttemptLimitNotReached,
} from "../../middleware/policy";
import type { InMemoryStore } from "../../lib/store";
import type { AssessmentAttemptRecord, AssessmentRecord } from "../../types/domain";

/** Strips server-only answer keys so learners can never inspect correct answers. */
function toSafeAssessment(assessment: AssessmentRecord) {
  return {
    id: assessment.id,
    courseId: assessment.courseId,
    title: assessment.title,
    description: assessment.description,
    durationMinutes: assessment.durationMinutes,
    maxAttempts: assessment.maxAttempts,
    passingScorePercent: assessment.passingScorePercent,
    questions: assessment.questions.map(({ correctOptionId: _hidden, ...q }) => q),
  };
}

export class AssessmentsService {
  constructor(private readonly store: InMemoryStore) {}

  private attemptKey(userId: string, assessmentId: string): string {
    return `${userId}:${assessmentId}`;
  }

  getById(assessmentId: string, userId: string) {
    const assessment = this.store.assessments.get(assessmentId);
    if (!assessment) {
      throw notFound("ASSESSMENT_NOT_FOUND", `Assessment "${assessmentId}" not found`);
    }
    const attempts = this.store.attempts.get(this.attemptKey(userId, assessmentId)) ?? [];
    return {
      ...toSafeAssessment(assessment),
      attemptsUsed: attempts.length,
      attemptsRemaining: Math.max(0, assessment.maxAttempts - attempts.length),
      attemptHistory: attempts.map(({ answers: _a, ...summary }) => summary),
    };
  }

  startAttempt(assessmentId: string, userId: string) {
    const assessment = this.store.assessments.get(assessmentId);
    if (!assessment) {
      throw notFound("ASSESSMENT_NOT_FOUND", `Assessment "${assessmentId}" not found`);
    }

    // Verify enrollment + entry prerequisite before permitting an attempt.
    assertAssessmentEligibility(this.store, userId, assessment);

    const key = this.attemptKey(userId, assessmentId);
    const history = this.store.attempts.get(key) ?? [];
    const active = history.find((a) => a.status === "in_progress");
    if (active) {
      return active;
    }

    const nextAttemptNumber = assertAttemptLimitNotReached(
      this.store,
      userId,
      assessment,
    );

    const now = Date.now();
    const attempt: AssessmentAttemptRecord = {
      id: `att-${crypto.randomUUID().slice(0, 8)}`,
      assessmentId: assessment.id,
      courseId: assessment.courseId,
      userId,
      attemptNumber: nextAttemptNumber,
      status: "in_progress",
      startedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + assessment.durationMinutes * 60_000).toISOString(),
      totalQuestions: assessment.questions.length,
    };

    history.push(attempt);
    this.store.attempts.set(key, history);
    return attempt;
  }

  submitAttempt(
    assessmentId: string,
    attemptId: string,
    userId: string,
    answers: Record<string, string>,
  ) {
    const assessment = this.store.assessments.get(assessmentId);
    if (!assessment) {
      throw notFound("ASSESSMENT_NOT_FOUND", `Assessment "${assessmentId}" not found`);
    }

    const key = this.attemptKey(userId, assessmentId);
    const history = this.store.attempts.get(key) ?? [];
    const attempt = history.find((a) => a.id === attemptId);
    if (!attempt) {
      throw notFound("ATTEMPT_NOT_FOUND", `Attempt "${attemptId}" not found`);
    }
    if (attempt.status === "submitted") {
      throw conflict("ATTEMPT_ALREADY_SUBMITTED", "This attempt has already been submitted and is immutable");
    }

    let correctCount = 0;
    let answeredCount = 0;
    for (const q of assessment.questions) {
      const selected = answers[q.id];
      if (selected) {
        answeredCount += 1;
        if (selected === q.correctOptionId) {
          correctCount += 1;
        }
      }
    }

    const total = assessment.questions.length;
    const scorePercent = total === 0 ? 0 : Math.round((correctCount / total) * 100);
    const passed = scorePercent >= assessment.passingScorePercent;
    const now = new Date().toISOString();

    attempt.status = "submitted";
    attempt.submittedAt = now;
    attempt.answers = { ...answers };
    attempt.answeredCount = answeredCount;
    attempt.scorePercent = scorePercent;
    attempt.passed = passed;
    attempt.receiptId = `RCPT-${attempt.attemptNumber}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;

    this.store.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId,
      type: "grade_posted",
      title: `Assessment graded: ${assessment.title}`,
      message: `Attempt #${attempt.attemptNumber} scored ${scorePercent}% (${passed ? "Passed" : "Not Passed"}).`,
      link: `/courses/${assessment.courseId}/assessments/${assessment.id}`,
      read: false,
      createdAt: now,
    });

    const { answers: _hiddenAnswers, ...safeSummary } = attempt;
    return safeSummary;
  }
}
