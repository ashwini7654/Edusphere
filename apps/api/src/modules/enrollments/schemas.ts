import { z } from "zod";

export const enrollSchema = z.object({
  courseId: z.string().trim().min(1, "courseId is required"),
});
