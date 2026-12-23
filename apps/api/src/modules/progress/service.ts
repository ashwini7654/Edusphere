import { conflict, forbidden, notFound } from "../../lib/errors";
import type { InMemoryStore } from "../../lib/store";

export class ProgressService {
  constructor(private readonly store: InMemoryStore) {}

  getCourseProgress(userId: string, courseId: string) {
    const course = this.store.courses.get(courseId);
    if (!course) {
      throw notFound("COURSE_NOT_FOUND", `Course "${courseId}" not found`);
    }
    const allLessons = course.topics.flatMap((t) => t.lessons);
    const completedLessonIds = this.store.lessonProgress
      .filter((p) => p.userId === userId && p.courseId === courseId)
      .map((p) => p.lessonId);
    const totalLessons = allLessons.length;
    const progressPercent =
      totalLessons === 0
        ? 0
        : Math.round((completedLessonIds.length / totalLessons) * 100);

    return {
      courseId,
      completedLessonIds,
      completedCount: completedLessonIds.length,
      totalLessons,
      progressPercent,
    };
  }

  completeLesson(userId: string, courseId: string, lessonId: string) {
    const enrolled = this.store.enrollments.some(
      (e) => e.userId === userId && e.courseId === courseId,
    );
    if (!enrolled) {
      throw forbidden("NOT_ENROLLED", "You must be enrolled in this course to complete lessons");
    }

    const course = this.store.courses.get(courseId);
    if (!course) {
      throw notFound("COURSE_NOT_FOUND", `Course "${courseId}" not found`);
    }

    const allLessons = course.topics.flatMap((t) => t.lessons);
    const lesson = allLessons.find((l) => l.id === lessonId);
    if (!lesson) {
      throw notFound("LESSON_NOT_FOUND", `Lesson "${lessonId}" not found in course`);
    }

    const completedSet = new Set(
      this.store.lessonProgress
        .filter((p) => p.userId === userId && p.courseId === courseId)
        .map((p) => p.lessonId),
    );

    const missingPrereqs = lesson.prerequisiteLessonIds.filter(
      (prereqId) => !completedSet.has(prereqId),
    );
    if (missingPrereqs.length > 0) {
      throw conflict(
        "PREREQUISITE_NOT_MET",
        "Complete all prerequisite lessons before marking this lesson complete",
        { missingPrerequisiteLessonIds: missingPrereqs },
      );
    }

    if (!completedSet.has(lessonId)) {
      this.store.lessonProgress.push({
        userId,
        courseId,
        lessonId,
        completedAt: new Date().toISOString(),
      });
    }

    return this.getCourseProgress(userId, courseId);
  }
}
