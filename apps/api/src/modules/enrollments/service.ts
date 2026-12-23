import crypto from "node:crypto";
import { conflict, notFound } from "../../lib/errors";
import type { InMemoryStore } from "../../lib/store";

export class EnrollmentsService {
  constructor(private readonly store: InMemoryStore) {}

  enroll(userId: string, courseId: string) {
    const course = this.store.courses.get(courseId);
    if (!course || course.status !== "published") {
      throw notFound("COURSE_NOT_FOUND", `Published course "${courseId}" not found`);
    }

    const existing = this.store.enrollments.find(
      (e) => e.userId === userId && e.courseId === courseId,
    );
    if (existing) {
      throw conflict(
        "ALREADY_ENROLLED",
        `User is already enrolled in "${course.title}"`,
      );
    }

    const now = new Date().toISOString();
    const record = {
      id: `enr-${crypto.randomUUID().slice(0, 8)}`,
      userId,
      courseId,
      enrolledAt: now,
    };
    this.store.enrollments.push(record);

    this.store.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId,
      type: "enrollment",
      title: `Enrolled in ${course.title}`,
      message: `You now have access to ${course.code}.`,
      link: `/courses/${course.id}/lessons/${course.topics[0]?.lessons[0]?.id ?? ""}`,
      read: false,
      createdAt: now,
    });

    return record;
  }

  listForUser(userId: string) {
    return this.store.enrollments
      .filter((e) => e.userId === userId)
      .map((enrollment) => {
        const course = this.store.courses.get(enrollment.courseId);
        const allLessons = course ? course.topics.flatMap((t) => t.lessons) : [];
        const completedCount = this.store.lessonProgress.filter(
          (p) => p.userId === userId && p.courseId === enrollment.courseId,
        ).length;
        const progressPercent =
          allLessons.length === 0
            ? 0
            : Math.round((completedCount / allLessons.length) * 100);

        return {
          ...enrollment,
          courseTitle: course?.title ?? enrollment.courseId,
          courseCode: course?.code ?? "",
          completedLessons: completedCount,
          totalLessons: allLessons.length,
          progressPercent,
        };
      });
  }
}
