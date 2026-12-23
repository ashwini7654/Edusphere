import crypto from "node:crypto";
import { conflict, forbidden, notFound } from "../../lib/errors";
import type { InMemoryStore } from "../../lib/store";
import type { AssessmentRecord, CourseRecord, LessonRecord } from "../../types/domain";
import type { AuthUser } from "../../types/express";

export type GradingState =
  | "draft"
  | "submitted"
  | "grading"
  | "graded"
  | "reevaluation_requested"
  | "reevaluated";

const ALLOWED_GRADING_TRANSITIONS: Record<GradingState, GradingState[]> = {
  draft: ["submitted"],
  submitted: ["grading"],
  grading: ["graded"],
  graded: ["reevaluation_requested"],
  reevaluation_requested: ["reevaluated"],
  reevaluated: ["reevaluation_requested"],
};

export interface LessonUnlockResult {
  unlocked: boolean;
  missingPrerequisiteLessonIds: string[];
}

export function evaluateLessonUnlock(
  completedLessonIds: Set<string>,
  lesson: LessonRecord,
): LessonUnlockResult {
  const missing = lesson.prerequisiteLessonIds.filter(
    (prereqId) => !completedLessonIds.has(prereqId),
  );
  return {
    unlocked: missing.length === 0,
    missingPrerequisiteLessonIds: missing,
  };
}

export function assertSequentialLessonUnlock(
  store: InMemoryStore,
  userId: string,
  course: CourseRecord,
  lessonId: string,
): LessonRecord {
  const allLessons = course.topics.flatMap((t) => t.lessons);
  const lesson = allLessons.find((l) => l.id === lessonId);
  if (!lesson) {
    throw notFound("LESSON_NOT_FOUND", `Lesson "${lessonId}" not found in course`);
  }

  const completedSet = new Set(
    store.lessonProgress
      .filter((p) => p.userId === userId && p.courseId === course.id)
      .map((p) => p.lessonId),
  );
  const unlock = evaluateLessonUnlock(completedSet, lesson);
  if (!unlock.unlocked) {
    throw conflict(
      "PREREQUISITE_NOT_MET",
      "Complete all prerequisite lessons before marking this lesson complete",
      { missingPrerequisiteLessonIds: unlock.missingPrerequisiteLessonIds },
    );
  }
  return lesson;
}

export function assertDeadlineNotPassed(
  deadlineIso: string,
  nowIso: string = new Date().toISOString(),
  allowLate = false,
): void {
  if (allowLate) return;
  const deadlineMs = Date.parse(deadlineIso);
  const nowMs = Date.parse(nowIso);
  if (!Number.isNaN(deadlineMs) && !Number.isNaN(nowMs) && nowMs > deadlineMs) {
    throw conflict(
      "DEADLINE_PASSED",
      "The submission deadline has passed and late submissions are not allowed",
      { deadline: deadlineIso, currentTime: nowIso },
    );
  }
}

export function assertAttemptLimitPolicy(
  store: InMemoryStore,
  userId: string,
  assessment: AssessmentRecord,
): number {
  const key = `${userId}:${assessment.id}`;
  const history = store.attempts.get(key) ?? [];
  if (history.length >= assessment.maxAttempts) {
    throw conflict(
      "ATTEMPT_LIMIT_REACHED",
      `Maximum attempt limit (${assessment.maxAttempts}) reached for this assessment`,
    );
  }
  return history.length + 1;
}

/**
 * Idempotent submission guard: returns the original recorded payload when
 * the same idempotencyKey is submitted more than once.
 */
export function executeIdempotent<T>(
  cache: Map<string, unknown>,
  idempotencyKey: string,
  operation: () => T,
): { result: T; deduplicated: boolean } {
  if (cache.has(idempotencyKey)) {
    return { result: cache.get(idempotencyKey) as T, deduplicated: true };
  }
  const result = operation();
  cache.set(idempotencyKey, result);
  return { result, deduplicated: false };
}

export function transitionGradingState(
  current: GradingState,
  next: GradingState,
): GradingState {
  const allowed = ALLOWED_GRADING_TRANSITIONS[current] ?? [];
  if (!allowed.includes(next)) {
    throw conflict(
      "INVALID_STATE_TRANSITION",
      `Cannot transition grading state from "${current}" to "${next}"`,
      { currentState: current, requestedState: next, allowedNextStates: allowed },
    );
  }
  return next;
}

export interface ReevaluationInput {
  entityId: string;
  currentState: GradingState;
  previousScore: number;
  newScore: number;
  maxScore: number;
  reason: string;
}

export interface ReevaluationResult {
  entityId: string;
  state: GradingState;
  previousScore: number;
  newScore: number;
  auditEventId: string;
}

export function performReevaluation(
  store: InMemoryStore,
  actor: AuthUser,
  input: ReevaluationInput,
): ReevaluationResult {
  if (!["assessor", "instructor", "admin"].includes(actor.role)) {
    throw forbidden(
      "INSUFFICIENT_ROLE",
      "Only an assessor, instructor, or administrator can perform grade re-evaluation",
    );
  }
  if (input.newScore < 0 || input.newScore > input.maxScore) {
    throw conflict(
      "SCORE_OUT_OF_RANGE",
      `New score (${input.newScore}) must be within [0, ${input.maxScore}]`,
    );
  }

  // Enforce explicit two-step state transition
  const requested = transitionGradingState(input.currentState, "reevaluation_requested");
  const finalized = transitionGradingState(requested, "reevaluated");

  const auditEventId = `aud-${crypto.randomUUID().slice(0, 8)}`;
  store.auditEvents.unshift({
    id: auditEventId,
    actorId: actor.userId,
    actorRole: actor.role,
    action: "grade_reevaluated",
    entityType: "submission",
    entityId: input.entityId,
    metadata: {
      previousScore: input.previousScore,
      newScore: input.newScore,
      reason: input.reason,
      previousState: input.currentState,
      newState: finalized,
    },
    createdAt: new Date().toISOString(),
  });

  return {
    entityId: input.entityId,
    state: finalized,
    previousScore: input.previousScore,
    newScore: input.newScore,
    auditEventId,
  };
}

export interface CertificateEligibilityEvaluation {
  courseId: string;
  courseCode: string;
  courseTitle: string;
  eligible: boolean;
  reasons: string[];
  completedLessons: number;
  requiredLessons: number;
  bestScore: number;
  passingScore: number;
}

/**
 * Single source of truth for certificate eligibility across API and UI.
 */
export function evaluateCertificateEligibility(
  store: InMemoryStore,
  userId: string,
  courseId: string,
): CertificateEligibilityEvaluation {
  const course = store.courses.get(courseId);
  if (!course) {
    throw notFound("COURSE_NOT_FOUND", `Course "${courseId}" not found`);
  }

  const allLessons = course.topics.flatMap((t) => t.lessons);
  const requiredLessons = allLessons.length;
  const completedLessons = store.lessonProgress.filter(
    (p) => p.userId === userId && p.courseId === courseId,
  ).length;
  const allLessonsComplete = requiredLessons > 0 && completedLessons >= requiredLessons;

  const courseAssessments = Array.from(store.assessments.values()).filter(
    (a) => a.courseId === courseId,
  );

  let bestScore = 0;
  let passingScore = 70;
  let passedRequiredAssessments = courseAssessments.length === 0;

  if (courseAssessments.length > 0) {
    passingScore = Math.max(...courseAssessments.map((a) => a.passingScorePercent));
    passedRequiredAssessments = courseAssessments.every((a) => {
      const submitted =
        store.attempts
          .get(`${userId}:${a.id}`)
          ?.filter((at) => at.status === "submitted") ?? [];
      const best = submitted.reduce((max, at) => Math.max(max, at.scorePercent ?? 0), 0);
      bestScore = Math.max(bestScore, best);
      return submitted.some((at) => at.passed === true);
    });
  } else if (allLessonsComplete) {
    bestScore = 100;
  }

  const reasons: string[] = [];
  if (!allLessonsComplete) {
    reasons.push(
      `Complete all required lessons (${completedLessons}/${requiredLessons} done).`,
    );
  }
  if (!passedRequiredAssessments) {
    reasons.push(
      `Pass all required course assessments (best score ${bestScore}%, required ${passingScore}%).`,
    );
  }

  return {
    courseId,
    courseCode: course.code,
    courseTitle: course.title,
    eligible: allLessonsComplete && passedRequiredAssessments,
    reasons,
    completedLessons,
    requiredLessons,
    bestScore,
    passingScore,
  };
}
