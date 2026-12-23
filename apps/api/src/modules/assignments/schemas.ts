import { z } from "zod";

export const submitAssignmentSchema = z.object({
  submissionText: z.string().trim().min(20).max(4000),
  fileName: z
    .string()
    .trim()
    .min(3)
    .regex(
      /^[a-zA-Z0-9._-]+\.(pdf|docx|zip|md|txt)$/i,
      "Allowed extensions: .pdf, .docx, .zip, .md, .txt",
    ),
  fileType: z.enum([
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/zip",
    "text/markdown",
    "text/plain",
  ]),
  fileSizeMb: z.coerce.number().positive().max(25),
});

export const gradeSubmissionSchema = z.object({
  rubricScores: z
    .array(
      z.object({
        criterionId: z.string().trim().min(1),
        pointsAwarded: z.coerce.number().min(0).max(100),
        comment: z.string().trim().max(400).optional(),
      }),
    )
    .min(1),
  feedback: z.string().trim().min(5).max(2000),
  status: z.enum(["graded", "needs_revision"]).default("graded"),
});
