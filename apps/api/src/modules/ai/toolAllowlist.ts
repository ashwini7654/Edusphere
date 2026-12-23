import { forbidden } from "../../lib/errors";
import type { Role } from "../../types/domain";

export type ToolMode = "read_only" | "consequential";

export interface AllowedAiTool {
  name: string;
  mode: ToolMode;
  description: string;
  allowedRoles: Role[];
  requiresApproval: boolean;
}

/**
 * Explicit allowlist separating read-only tools from consequential/write tools.
 * Any tool not registered here is rejected with 403 TOOL_NOT_ALLOWED.
 */
export const AI_TOOL_ALLOWLIST: Record<string, AllowedAiTool> = {
  search_lessons: {
    name: "search_lessons",
    mode: "read_only",
    description: "Search authorized lesson chunks inside the caller's tenant.",
    allowedRoles: ["learner", "instructor", "course_author", "assessor", "admin"],
    requiresApproval: false,
  },
  get_course_outline: {
    name: "get_course_outline",
    mode: "read_only",
    description: "Read course topic and lesson structure.",
    allowedRoles: ["learner", "instructor", "course_author", "assessor", "admin"],
    requiresApproval: false,
  },
  check_progress: {
    name: "check_progress",
    mode: "read_only",
    description: "Check the caller's own enrollment progress.",
    allowedRoles: ["learner", "instructor", "course_author", "assessor", "admin"],
    requiresApproval: false,
  },
  propose_course_publish: {
    name: "propose_course_publish",
    mode: "consequential",
    description: "Propose publishing a draft course (requires human approval).",
    allowedRoles: ["course_author", "instructor", "admin"],
    requiresApproval: true,
  },
  propose_grade_adjustment: {
    name: "propose_grade_adjustment",
    mode: "consequential",
    description: "Propose an audited rubric grade adjustment (requires human approval).",
    allowedRoles: ["assessor", "instructor", "admin"],
    requiresApproval: true,
  },
  propose_bulk_notify: {
    name: "propose_bulk_notify",
    mode: "consequential",
    description: "Propose sending a cohort notification (requires human approval).",
    allowedRoles: ["instructor", "admin"],
    requiresApproval: true,
  },
};

export function authorizeAiToolCall(
  toolName: string,
  role: Role,
): AllowedAiTool {
  const tool = AI_TOOL_ALLOWLIST[toolName];
  if (!tool) {
    throw forbidden(
      "TOOL_NOT_ALLOWED",
      `AI tool "${toolName}" is not in the approved allowlist`,
    );
  }
  if (!tool.allowedRoles.includes(role)) {
    throw forbidden(
      "TOOL_ROLE_FORBIDDEN",
      `Role "${role}" is not permitted to invoke tool "${toolName}"`,
    );
  }
  return tool;
}
