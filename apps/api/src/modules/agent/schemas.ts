import { z } from "zod";

export const startCoursePublishSchema = z.object({
  courseId: z.string().trim().min(1, "courseId is required"),
  idempotencyKey: z.string().trim().min(3, "idempotencyKey must be at least 3 chars").max(128),
  tenantId: z.string().trim().min(1).default("tenant-orion"),
  maxIterations: z.coerce.number().int().min(1).max(10).default(6),
});

export const inspectCourseToolArgsSchema = z.object({
  courseId: z.string().trim().min(1),
});

export const checkComplianceToolArgsSchema = z.object({
  courseId: z.string().trim().min(1),
});

export type StartCoursePublishInput = z.infer<typeof startCoursePublishSchema>;
