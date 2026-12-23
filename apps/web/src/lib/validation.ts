import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

export const SELF_SIGNUP_ROLES = [
  "learner",
  "instructor",
  "course_author",
  "assessor",
] as const;

export type SelfSignupRole = (typeof SELF_SIGNUP_ROLES)[number];

export const signupSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters.")
      .max(80, "Full name must be 80 characters or fewer."),
    email: z.string().trim().email("Enter a valid email address."),
    role: z.enum(SELF_SIGNUP_ROLES).default("learner"),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(128, "Password cannot exceed 128 characters."),
    confirmPassword: z.string().min(1, "Please confirm your password."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const profileUpdateSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, "Display name must be at least 2 characters.")
    .max(80, "Display name must be 80 characters or fewer."),
  bio: z.string().trim().max(400, "Bio must be 400 characters or fewer."),
  timezone: z.string().trim().min(2, "Select a valid timezone.").max(64),
});

export const certificateVerifySchema = z.object({
  code: z
    .string()
    .trim()
    .min(4, "Enter a verification code (e.g., EDU-DEMO-9042-K7).")
    .max(64),
});

export const assignmentSubmissionSchema = z.object({
  submissionText: z
    .string()
    .trim()
    .min(20, "Submission summary must be at least 20 characters.")
    .max(4000, "Submission summary cannot exceed 4,000 characters."),
  fileName: z
    .string()
    .trim()
    .min(3, "Please provide a valid file name (e.g., solution.pdf).")
    .regex(
      /^[a-zA-Z0-9._-]+\.(pdf|docx|zip|md|txt)$/i,
      "Allowed extensions: .pdf, .docx, .zip, .md, .txt.",
    ),
  fileType: z.enum([
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/zip",
    "text/markdown",
    "text/plain",
  ]),
  fileSizeMb: z
    .number({ invalid_type_error: "File size must be a valid number." })
    .positive("File size must be greater than 0 MB.")
    .max(25, "Maximum allowed file size is 25 MB."),
});

export type AssignmentSubmissionInput = z.infer<
  typeof assignmentSubmissionSchema
>;

export const addLessonSchema = z.object({
  topicId: z.string().trim().min(1, "Please select a target topic."),
  title: z
    .string()
    .trim()
    .min(4, "Lesson title must be at least 4 characters.")
    .max(120, "Lesson title must be 120 characters or fewer."),
  type: z.enum(["reading", "video", "lab"]),
  durationMinutes: z
    .number({ invalid_type_error: "Duration must be a number." })
    .int("Duration must be a whole number of minutes.")
    .min(5, "Duration must be at least 5 minutes.")
    .max(240, "Duration cannot exceed 240 minutes."),
  summary: z
    .string()
    .trim()
    .min(12, "Please provide a brief lesson summary (min 12 characters).")
    .max(500, "Summary must be 500 characters or fewer."),
  prerequisiteLessonId: z.string().optional(),
});

export type AddLessonInput = z.infer<typeof addLessonSchema>;

export const addAssessmentSchema = z.object({
  title: z
    .string()
    .trim()
    .min(5, "Assessment title must be at least 5 characters.")
    .max(120, "Assessment title must be 120 characters or fewer."),
  description: z
    .string()
    .trim()
    .min(12, "Description must be at least 12 characters.")
    .max(500, "Description must be 500 characters or fewer."),
  durationMinutes: z
    .number({ invalid_type_error: "Time limit must be a number." })
    .int("Time limit must be a whole number.")
    .min(5, "Time limit must be at least 5 minutes.")
    .max(180, "Time limit cannot exceed 180 minutes."),
  maxAttempts: z
    .number({ invalid_type_error: "Max attempts must be a number." })
    .int("Max attempts must be a whole number.")
    .min(1, "Must allow at least 1 attempt.")
    .max(5, "Maximum allowed attempts is 5."),
  passingScorePercent: z
    .number({ invalid_type_error: "Passing score must be a number." })
    .int("Passing score must be a whole number.")
    .min(50, "Passing score must be at least 50%.")
    .max(100, "Passing score cannot exceed 100%."),
});

export type AddAssessmentInput = z.infer<typeof addAssessmentSchema>;

export const aiCorrectionSchema = z.object({
  correction: z
    .string()
    .trim()
    .min(6, "Please describe the correction (at least 6 characters).")
    .max(400, "Correction note must be 400 characters or fewer."),
});

export function extractFieldErrors(
  error: z.ZodError,
): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}

export function getPasswordStrength(password: string): {
  score: number;
  label: "Weak" | "Fair" | "Good" | "Strong";
} {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  if (score <= 1) return { score, label: "Weak" };
  if (score === 2) return { score, label: "Fair" };
  if (score === 3) return { score, label: "Good" };
  return { score, label: "Strong" };
}
