import { z } from "zod";

export const listCoursesQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  category: z.string().trim().max(80).optional(),
  difficulty: z.enum(["Beginner", "Intermediate", "Advanced"]).optional(),
  status: z.enum(["draft", "published"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const createCourseSchema = z.object({
  code: z.string().trim().min(3).max(20),
  title: z.string().trim().min(4).max(140),
  category: z.string().trim().min(2).max(80),
  difficulty: z.enum(["Beginner", "Intermediate", "Advanced"]),
  durationHours: z.coerce.number().int().min(1).max(200),
  summary: z.string().trim().min(12).max(600),
  prerequisiteCourseIds: z.array(z.string().trim().min(1)).optional(),
});

export const updateCourseSchema = createCourseSchema.partial();

export const addTopicSchema = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(6).max(400),
});

export const addLessonSchema = z.object({
  title: z.string().trim().min(4).max(140),
  type: z.enum(["reading", "video", "lab"]),
  durationMinutes: z.coerce.number().int().min(5).max(240),
  summary: z.string().trim().min(12).max(500),
  content: z.array(z.string().trim().min(1)).optional(),
  keyTakeaways: z.array(z.string().trim().min(1)).optional(),
  prerequisiteLessonIds: z.array(z.string().trim().min(1)).optional(),
});

export const setCourseStatusSchema = z.object({
  status: z.enum(["draft", "published"]),
});
