import { z } from "zod";
import type { PromptSurface } from "./prompts";

export const aiAssistRequestSchema = z.object({
  prompt: z.string().trim().min(3, "Prompt must be at least 3 characters").max(1500),
  surface: z
    .enum(["dashboard", "lesson", "author", "catalog", "general"])
    .default("general"),
  courseId: z.string().trim().min(1).optional(),
  lessonId: z.string().trim().min(1).optional(),
  requestedTool: z.string().trim().min(1).max(64).optional(),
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
  toolUsed: z.string().optional(),
  approvalRequired: z.boolean().optional(),
  redactedOutput: z.boolean().optional(),
});

export const createApprovalProposalSchema = z.object({
  toolName: z.string().trim().min(1).max(64),
  actionSummary: z.string().trim().min(5).max(500),
  proposedPayload: z.record(z.unknown()).default({}),
});

export const approvalDecisionSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  decisionNote: z.string().trim().max(400).optional(),
});

export type AiAssistRequest = z.infer<typeof aiAssistRequestSchema>;
export type AiAssistResponse = z.infer<typeof aiAssistResponseSchema>;
export type AiCitationOutput = AiAssistResponse["citations"][number];
export type AiSurface = PromptSurface;
