import { z } from "zod";
import type { PromptSurface } from "./prompts";

export const aiAssistRequestSchema = z.object({
  prompt: z.string().trim().min(3, "Prompt must be at least 3 characters").max(1500),
  surface: z
    .enum(["dashboard", "lesson", "author", "catalog", "general"])
    .default("general"),
  courseId: z.string().trim().min(1).optional(),
  lessonId: z.string().trim().min(1).optional(),
});

export const aiAssistResponseSchema = z.object({
  answer: z.string().min(1),
  citations: z.array(
    z.object({
      lessonTitle: z.string(),
      section: z.string(),
      courseTitle: z.string().optional(),
    }),
  ),
  model: z.string(),
  provider: z.string(),
  promptVersion: z.string(),
});

export type AiAssistRequest = z.infer<typeof aiAssistRequestSchema>;
export type AiAssistResponse = z.infer<typeof aiAssistResponseSchema>;
export type AiCitationOutput = AiAssistResponse["citations"][number];
export type AiSurface = PromptSurface;
