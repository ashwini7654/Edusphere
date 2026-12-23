import crypto from "node:crypto";
import { z } from "zod";
import { badRequest, forbidden } from "../../lib/errors";
import type { InMemoryStore } from "../../lib/store";
import type { Role } from "../../types/domain";
import type { AuthUser } from "../../types/express";
import { AiApprovalsService } from "../ai/approvals";
import { evaluateCertificateEligibility } from "../engine/engine";

export interface McpToolDefinition {
  name: string;
  description: string;
  mode: "read_only" | "write";
  allowedRoles: Role[];
  timeoutMs: number;
  requiresApproval: boolean;
  inputJsonSchema: Record<string, unknown>;
  errorContract: string[];
}

const searchCoursesInput = z.object({
  query: z.string().trim().max(120).optional(),
  difficulty: z.enum(["Beginner", "Intermediate", "Advanced"]).optional(),
});

const searchCoursesOutput = z.object({
  courses: z.array(
    z.object({
      id: z.string(),
      code: z.string(),
      title: z.string(),
      difficulty: z.string(),
      category: z.string(),
    }),
  ),
  total: z.number().int().nonnegative(),
});

const getProgressInput = z.object({
  courseId: z.string().trim().min(1),
  userId: z.string().trim().min(1).optional(),
});

const getProgressOutput = z.object({
  courseId: z.string(),
  userId: z.string(),
  completedLessons: z.number().int().nonnegative(),
  requiredLessons: z.number().int().nonnegative(),
  bestScore: z.number(),
  eligibleForCertificate: z.boolean(),
  reasons: z.array(z.string()),
});

const requestPublishInput = z.object({
  courseId: z.string().trim().min(1),
  idempotencyKey: z.string().trim().min(3).max(128),
  summary: z.string().trim().min(5).max(300),
});

const requestPublishOutput = z.object({
  approvalId: z.string(),
  status: z.literal("pending_approval"),
  courseId: z.string(),
  deduplicated: z.boolean(),
});

export const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: "edusphere_search_courses",
    description: "Search published EduSphere courses by keyword and optional difficulty.",
    mode: "read_only",
    allowedRoles: ["learner", "instructor", "course_author", "assessor", "admin"],
    timeoutMs: 2000,
    requiresApproval: false,
    inputJsonSchema: {
      type: "object",
      properties: {
        query: { type: "string", maxLength: 120 },
        difficulty: { type: "string", enum: ["Beginner", "Intermediate", "Advanced"] },
      },
      additionalProperties: false,
    },
    errorContract: ["VALIDATION_ERROR", "TOOL_NOT_ALLOWED"],
  },
  {
    name: "edusphere_get_learner_progress",
    description: "Fetch learner lesson progress and certificate eligibility for a course.",
    mode: "read_only",
    allowedRoles: ["learner", "instructor", "assessor", "admin"],
    timeoutMs: 2000,
    requiresApproval: false,
    inputJsonSchema: {
      type: "object",
      properties: {
        courseId: { type: "string" },
        userId: { type: "string" },
      },
      required: ["courseId"],
      additionalProperties: false,
    },
    errorContract: ["VALIDATION_ERROR", "FORBIDDEN", "COURSE_NOT_FOUND"],
  },
  {
    name: "edusphere_request_course_publish",
    description: "Create a human-in-the-loop approval request to publish a course (never executes directly).",
    mode: "write",
    allowedRoles: ["course_author", "instructor", "admin"],
    timeoutMs: 3000,
    requiresApproval: true,
    inputJsonSchema: {
      type: "object",
      properties: {
        courseId: { type: "string" },
        idempotencyKey: { type: "string", minLength: 3 },
        summary: { type: "string", minLength: 5 },
      },
      required: ["courseId", "idempotencyKey", "summary"],
      additionalProperties: false,
    },
    errorContract: ["VALIDATION_ERROR", "TOOL_NOT_ALLOWED", "INSUFFICIENT_ROLE"],
  },
];

export class McpToolRegistry {
  private readonly approvals: AiApprovalsService;
  private readonly publishIdempotency = new Map<string, string>();

  constructor(private readonly store: InMemoryStore) {
    this.approvals = new AiApprovalsService(store);
  }

  listTools(): McpToolDefinition[] {
    return MCP_TOOLS;
  }

  callTool(
    toolName: string,
    rawArgs: Record<string, unknown>,
    actor: AuthUser,
  ): { toolName: string; mode: "read_only" | "write"; result: unknown } {
    const def = MCP_TOOLS.find((t) => t.name === toolName);
    if (!def) {
      throw forbidden(
        "TOOL_NOT_ALLOWED",
        `MCP tool "${toolName}" is not registered or is disallowed`,
      );
    }

    if (!def.allowedRoles.includes(actor.role)) {
      throw forbidden(
        "INSUFFICIENT_ROLE",
        `Role "${actor.role}" cannot call MCP tool "${toolName}"`,
      );
    }

    const now = new Date().toISOString();
    let result: unknown;

    if (toolName === "edusphere_search_courses") {
      const parsed = searchCoursesInput.safeParse(rawArgs);
      if (!parsed.success) {
        throw badRequest("VALIDATION_ERROR", "Invalid arguments for edusphere_search_courses", parsed.error.flatten().fieldErrors);
      }
      const term = parsed.data.query?.toLowerCase();
      const matches = Array.from(this.store.courses.values())
        .filter((c) => c.status === "published")
        .filter((c) => !parsed.data.difficulty || c.difficulty === parsed.data.difficulty)
        .filter(
          (c) =>
            !term ||
            c.title.toLowerCase().includes(term) ||
            c.code.toLowerCase().includes(term) ||
            c.summary.toLowerCase().includes(term),
        )
        .map((c) => ({
          id: c.id,
          code: c.code,
          title: c.title,
          difficulty: c.difficulty,
          category: c.category,
        }));

      result = searchCoursesOutput.parse({ courses: matches, total: matches.length });
    } else if (toolName === "edusphere_get_learner_progress") {
      const parsed = getProgressInput.safeParse(rawArgs);
      if (!parsed.success) {
        throw badRequest("VALIDATION_ERROR", "Invalid arguments for edusphere_get_learner_progress", parsed.error.flatten().fieldErrors);
      }
      const targetUserId = parsed.data.userId ?? actor.userId;
      if (
        targetUserId !== actor.userId &&
        !["instructor", "assessor", "admin"].includes(actor.role)
      ) {
        throw forbidden(
          "FORBIDDEN",
          "Learners may only inspect their own progress",
        );
      }

      const evalResult = evaluateCertificateEligibility(
        this.store,
        targetUserId,
        parsed.data.courseId,
      );
      result = getProgressOutput.parse({
        courseId: evalResult.courseId,
        userId: targetUserId,
        completedLessons: evalResult.completedLessons,
        requiredLessons: evalResult.requiredLessons,
        bestScore: evalResult.bestScore,
        eligibleForCertificate: evalResult.eligible,
        reasons: evalResult.reasons,
      });
    } else if (toolName === "edusphere_request_course_publish") {
      const parsed = requestPublishInput.safeParse(rawArgs);
      if (!parsed.success) {
        throw badRequest("VALIDATION_ERROR", "Invalid arguments for edusphere_request_course_publish", parsed.error.flatten().fieldErrors);
      }

      const existingApprovalId = this.publishIdempotency.get(parsed.data.idempotencyKey);
      if (existingApprovalId) {
        result = requestPublishOutput.parse({
          approvalId: existingApprovalId,
          status: "pending_approval",
          courseId: parsed.data.courseId,
          deduplicated: true,
        });
      } else {
        const approval = this.approvals.propose(actor, {
          toolName: "propose_course_publish",
          actionSummary: parsed.data.summary,
          proposedPayload: {
            courseId: parsed.data.courseId,
            source: "mcp_tool",
            idempotencyKey: parsed.data.idempotencyKey,
          },
        });
        this.publishIdempotency.set(parsed.data.idempotencyKey, approval.id);
        result = requestPublishOutput.parse({
          approvalId: approval.id,
          status: "pending_approval",
          courseId: parsed.data.courseId,
          deduplicated: false,
        });
      }
    }

    this.store.auditEvents.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      actorId: actor.userId,
      actorRole: actor.role,
      action: "mcp_tool_called",
      entityType: "mcp_tool",
      entityId: toolName,
      metadata: { mode: def.mode },
      createdAt: now,
    });

    return { toolName: def.name, mode: def.mode, result };
  }
}
