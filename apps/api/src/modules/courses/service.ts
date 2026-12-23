import crypto from "node:crypto";
import { conflict, notFound } from "../../lib/errors";
import { assertCourseOwnership } from "../../middleware/policy";
import type { InMemoryStore } from "../../lib/store";
import type { CourseRecord, CourseStatus, LessonRecord, Role, TopicRecord } from "../../types/domain";
import type { AuthUser } from "../../types/express";

const AUTHOR_ROLES: Role[] = ["course_author", "instructor", "admin"];

export class CoursesService {
  constructor(private readonly store: InMemoryStore) {}

  list(
    query: {
      q?: string;
      category?: string;
      difficulty?: string;
      status?: CourseStatus;
      page: number;
      limit: number;
    },
    viewerRole?: Role,
  ) {
    const canViewDrafts = viewerRole !== undefined && AUTHOR_ROLES.includes(viewerRole);
    const term = query.q?.toLowerCase();

    const filtered = Array.from(this.store.courses.values()).filter((course) => {
      if (!canViewDrafts && course.status !== "published") return false;
      if (query.status && course.status !== query.status) return false;
      if (query.category && course.category !== query.category) return false;
      if (query.difficulty && course.difficulty !== query.difficulty) return false;
      if (
        term &&
        !course.title.toLowerCase().includes(term) &&
        !course.code.toLowerCase().includes(term) &&
        !course.summary.toLowerCase().includes(term)
      ) {
        return false;
      }
      return true;
    });

    const total = filtered.length;
    const start = (query.page - 1) * query.limit;
    const items = filtered.slice(start, start + query.limit).map((course) => ({
      ...course,
      enrolledCount: this.store.enrollments.filter((e) => e.courseId === course.id).length,
      lessonCount: course.topics.reduce((acc, t) => acc + t.lessons.length, 0),
    }));

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  getById(courseId: string, viewerRole?: Role) {
    const course = this.store.courses.get(courseId);
    if (!course) {
      throw notFound("COURSE_NOT_FOUND", `Course "${courseId}" not found`);
    }
    const canViewDrafts = viewerRole !== undefined && AUTHOR_ROLES.includes(viewerRole);
    if (course.status === "draft" && !canViewDrafts) {
      throw notFound("COURSE_NOT_FOUND", `Course "${courseId}" not found`);
    }

    const assessments = Array.from(this.store.assessments.values())
      .filter((a) => a.courseId === courseId)
      .map((a) => ({
        id: a.id,
        title: a.title,
        description: a.description,
        durationMinutes: a.durationMinutes,
        maxAttempts: a.maxAttempts,
        passingScorePercent: a.passingScorePercent,
        questionCount: a.questions.length,
      }));

    const assignments = Array.from(this.store.assignments.values()).filter(
      (a) => a.courseId === courseId,
    );

    return {
      ...course,
      enrolledCount: this.store.enrollments.filter((e) => e.courseId === courseId).length,
      assessments,
      assignments,
    };
  }

  create(
    input: {
      code: string;
      title: string;
      category: string;
      difficulty: CourseRecord["difficulty"];
      durationHours: number;
      summary: string;
      prerequisiteCourseIds?: string[];
    },
    actorId: string,
  ): CourseRecord {
    const existingCode = Array.from(this.store.courses.values()).find(
      (c) => c.code.toLowerCase() === input.code.toLowerCase(),
    );
    if (existingCode) {
      throw conflict("COURSE_CODE_EXISTS", `Course code "${input.code}" already exists`);
    }

    const actor = this.store.users.get(actorId);
    const id = input.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 48) + `-${crypto.randomUUID().slice(0, 4)}`;
    const now = new Date().toISOString();

    const course: CourseRecord = {
      id,
      code: input.code.toUpperCase(),
      title: input.title,
      category: input.category,
      difficulty: input.difficulty,
      instructorId: actorId,
      instructorName: actor?.displayName ?? "EduSphere Instructor",
      status: "draft",
      durationHours: input.durationHours,
      summary: input.summary,
      prerequisiteCourseIds: input.prerequisiteCourseIds ?? [],
      topics: [],
      createdAt: now,
      updatedAt: now,
    };

    this.store.courses.set(course.id, course);
    return course;
  }

  update(
    courseId: string,
    patch: Partial<{
      code: string;
      title: string;
      category: string;
      difficulty: CourseRecord["difficulty"];
      durationHours: number;
      summary: string;
      prerequisiteCourseIds: string[];
    }>,
    actor?: AuthUser,
  ): CourseRecord {
    const course = this.store.courses.get(courseId);
    if (!course) {
      throw notFound("COURSE_NOT_FOUND", `Course "${courseId}" not found`);
    }
    if (actor) assertCourseOwnership(course, actor);
    if (patch.code !== undefined) course.code = patch.code.toUpperCase();
    if (patch.title !== undefined) course.title = patch.title;
    if (patch.category !== undefined) course.category = patch.category;
    if (patch.difficulty !== undefined) course.difficulty = patch.difficulty;
    if (patch.durationHours !== undefined) course.durationHours = patch.durationHours;
    if (patch.summary !== undefined) course.summary = patch.summary;
    if (patch.prerequisiteCourseIds !== undefined) {
      course.prerequisiteCourseIds = patch.prerequisiteCourseIds;
    }
    course.updatedAt = new Date().toISOString();
    return course;
  }

  setStatus(courseId: string, status: CourseStatus, actor?: AuthUser): CourseRecord {
    const course = this.store.courses.get(courseId);
    if (!course) {
      throw notFound("COURSE_NOT_FOUND", `Course "${courseId}" not found`);
    }
    if (actor) assertCourseOwnership(course, actor);
    course.status = status;
    course.updatedAt = new Date().toISOString();
    return course;
  }

  addTopic(
    courseId: string,
    input: { title: string; description: string },
    actor?: AuthUser,
  ): TopicRecord {
    const course = this.store.courses.get(courseId);
    if (!course) {
      throw notFound("COURSE_NOT_FOUND", `Course "${courseId}" not found`);
    }
    if (actor) assertCourseOwnership(course, actor);
    const topic: TopicRecord = {
      id: `topic-${crypto.randomUUID().slice(0, 8)}`,
      courseId,
      title: input.title,
      description: input.description,
      order: course.topics.length + 1,
      lessons: [],
    };
    course.topics.push(topic);
    course.updatedAt = new Date().toISOString();
    return topic;
  }

  addLesson(
    courseId: string,
    topicId: string,
    input: {
      title: string;
      type: LessonRecord["type"];
      durationMinutes: number;
      summary: string;
      content?: string[];
      keyTakeaways?: string[];
      prerequisiteLessonIds?: string[];
    },
    actor?: AuthUser,
  ): LessonRecord {
    const course = this.store.courses.get(courseId);
    if (!course) {
      throw notFound("COURSE_NOT_FOUND", `Course "${courseId}" not found`);
    }
    if (actor) assertCourseOwnership(course, actor);
    const topic = course.topics.find((t) => t.id === topicId);
    if (!topic) {
      throw notFound("TOPIC_NOT_FOUND", `Topic "${topicId}" not found in course`);
    }
    const lesson: LessonRecord = {
      id: `lesson-${crypto.randomUUID().slice(0, 8)}`,
      topicId,
      title: input.title,
      type: input.type,
      durationMinutes: input.durationMinutes,
      summary: input.summary,
      content: input.content && input.content.length > 0 ? input.content : [input.summary],
      keyTakeaways: input.keyTakeaways ?? [],
      prerequisiteLessonIds: input.prerequisiteLessonIds ?? [],
      order: topic.lessons.length + 1,
    };
    topic.lessons.push(lesson);
    course.updatedAt = new Date().toISOString();
    return lesson;
  }
}
