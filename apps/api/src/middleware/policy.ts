import { conflict, forbidden, notFound } from "../lib/errors";
import type { InMemoryStore } from "../lib/store";
import type {
  AssessmentRecord,
  CourseRecord,
  LessonRecord,
} from "../types/domain";
import type { AuthUser } from "../types/express";

/**
 * Centralized server-side authorization and integrity policy helpers.
 * Client-side UI gating is never trusted; services invoke these guards directly.
 */
export function assertCourseOwnership(
  course: CourseRecord,
  actor: AuthUser,
): void {
  if (actor.role === "admin") return;
  if (
    (actor.role === "course_author" || actor.role === "instructor") &&
    course.instructorId === actor.userId
  ) {
    return;
  }
  throw forbidden(
    "NOT_COURSE_OWNER",
    "Only the owning course author, instructor, or an administrator can modify this course",
  );
}

export function assertEnrolled(
  store: InMemoryStore,
  userId: string,
  courseId: string,
): void {
  const enrolled = store.enrollments.some(
    (e) => e.userId === userId && e.courseId === courseId,
  );
  if (!enrolled) {
    throw forbidden(
      "NOT_ENROLLED",
      "You must be enrolled in this course to access this resource",
    );
  }
}

export function assertLessonPrerequisitesMet(
  store: InMemoryStore,
  userId: string,
  course: CourseRecord,
  lesson: LessonRecord,
): void {
  const completedSet = new Set(
    store.lessonProgress
      .filter((p) => p.userId === userId && p.courseId === course.id)
      .map((p) => p.lessonId),
  );
  const missing = lesson.prerequisiteLessonIds.filter(
    (prereqId) => !completedSet.has(prereqId),
  );
  if (missing.length > 0) {
    throw conflict(
      "PREREQUISITE_NOT_MET",
      "Complete all prerequisite lessons before proceeding",
      { missingPrerequisiteLessonIds: missing },
    );
  }
}

export function assertAssessmentEligibility(
  store: InMemoryStore,
  userId: string,
  assessment: AssessmentRecord,
): void {
  const course = store.courses.get(assessment.courseId);
  if (!course) {
    throw notFound("COURSE_NOT_FOUND", `Course "${assessment.courseId}" not found`);
  }

  assertEnrolled(store, userId, assessment.courseId);

  // Require the course's entry lesson (first lesson) to be completed if lessons exist.
  const entryLesson = course.topics[0]?.lessons[0];
  if (entryLesson) {
    const completed = store.lessonProgress.some(
      (p) =>
        p.userId === userId &&
        p.courseId === course.id &&
        p.lessonId === entryLesson.id,
    );
    if (!completed) {
      throw conflict(
        "PREREQUISITE_NOT_MET",
        `Complete the entry lesson "${entryLesson.title}" before starting this assessment`,
        { missingPrerequisiteLessonIds: [entryLesson.id] },
      );
    }
  }
}

export function assertAttemptLimitNotReached(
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

export function assertApprovalReviewer(actor: AuthUser): void {
  if (!["admin", "instructor", "assessor", "course_author"].includes(actor.role)) {
    throw forbidden(
      "INSUFFICIENT_ROLE",
      "Only authorized reviewers can approve or reject proposed AI actions",
    );
  }
}
