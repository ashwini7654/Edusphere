import { z } from "zod";
import { ALL_ROLES } from "../../types/domain";

export const signupSchema = z.object({
  email: z.string().trim().email("Valid email address is required").max(160),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password cannot exceed 128 characters"),
  displayName: z
    .string()
    .trim()
    .min(2, "Display name must be at least 2 characters")
    .max(80, "Display name cannot exceed 80 characters"),
  // Optional role: 'learner' | 'instructor' | 'course_author' | 'assessor' allowed on signup.
  // 'admin' is parsed here so AuthService can explicitly reject it with 403 PRIVILEGE_ESCALATION_BLOCKED.
  role: z.enum(ALL_ROLES as [string, ...string[]]).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Valid email address is required"),
  password: z.string().min(1, "Password is required"),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(1).optional(),
});

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(80).optional(),
  bio: z.string().trim().max(400).optional(),
  timezone: z.string().trim().min(2).max(64).optional(),
  notificationPrefs: z
    .object({
      deadlines: z.boolean().optional(),
      grades: z.boolean().optional(),
      certificates: z.boolean().optional(),
      announcements: z.boolean().optional(),
    })
    .optional(),
});
