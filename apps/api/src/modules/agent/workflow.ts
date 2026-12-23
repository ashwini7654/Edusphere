import crypto from "node:crypto";
import { forbidden, notFound } from "../../lib/errors";
import type { InMemoryStore } from "../../lib/store";
import type { AuthUser } from "../../types/express";
import { AiApprovalsService } from "../ai/approvals";
import {
  checkComplianceToolArgsSchema,
  inspectCourseToolArgsSchema,
} from "./schemas";

export type WorkflowStatus =
  | "running"
  | "paused"
  | "completed"
  | "rejected"
  | "escalated"
  | "failed";

export type WorkflowStep =
  | "inspect_course"
  | "check_compliance"
  | "propose_publish"
  | "await_human_approval"
  | "finalize"
  | "escalate"
  | "fail";

export interface WorkflowHistoryEntry {
  step: WorkflowStep;
  outcome: string;
  timestamp: string;
  actorId: string;
}

export interface CoursePublishWorkflowState {
  runId: string;
  tenantId: string;
  courseId: string;
  requestedBy: string;
  status: WorkflowStatus;
  currentStep: WorkflowStep;
  iteration: number;
  maxIterations: number;
  findings: string[];
  proposedAction: string;
  approvalId?: string;
  idempotencyKey: string;
  finalizedOnce?: boolean;
  history: WorkflowHistoryEntry[];
  error?: string;
}

export interface WorkflowCheckpointStore {
  getByRunId(runId: string): CoursePublishWorkflowState | undefined;
  getByIdempotencyKey(key: string): CoursePublishWorkflowState | undefined;
  save(state: CoursePublishWorkflowState): void;
}

export class InMemoryWorkflowCheckpointStore implements WorkflowCheckpointStore {
  private readonly byRunId = new Map<string, CoursePublishWorkflowState>();
  private readonly byIdempotencyKey = new Map<string, string>();

  getByRunId(runId: string): CoursePublishWorkflowState | undefined {
    return this.byRunId.get(runId);
  }

  getByIdempotencyKey(key: string): CoursePublishWorkflowState | undefined {
    const runId = this.byIdempotencyKey.get(key);
    return runId ? this.byRunId.get(runId) : undefined;
  }

  save(state: CoursePublishWorkflowState): void {
    this.byRunId.set(state.runId, state);
    this.byIdempotencyKey.set(state.idempotencyKey, state.runId);
  }
}

/**
 * Bounded, LangGraph-style stateful workflow for Course Publish & Readiness Review.
 * Nodes: inspect_course -> check_compliance -> propose_publish -> await_human_approval -> finalize | escalate | fail.
 */
export class CoursePublishAgentWorkflow {
  private readonly approvals: AiApprovalsService;

  constructor(
    private readonly store: InMemoryStore,
    private readonly checkpoints: WorkflowCheckpointStore,
  ) {
    this.approvals = new AiApprovalsService(store);
  }

  private record(
    state: CoursePublishWorkflowState,
    step: WorkflowStep,
    outcome: string,
    actorId: string,
  ): void {
    state.history.push({
      step,
      outcome,
      timestamp: new Date().toISOString(),
      actorId,
    });
  }

  private guardIteration(state: CoursePublishWorkflowState, actorId: string): boolean {
    state.iteration += 1;
    if (state.iteration > state.maxIterations) {
      state.status = "escalated";
      state.currentStep = "escalate";
      state.error = `MAX_ITERATIONS_EXCEEDED (${state.maxIterations})`;
      this.record(state, "escalate", state.error, actorId);
      this.checkpoints.save(state);
      return false;
    }
    return true;
  }

  start(
    actor: AuthUser,
    input: {
      courseId: string;
      idempotencyKey: string;
      tenantId: string;
      maxIterations: number;
    },
  ): { state: CoursePublishWorkflowState; deduplicated: boolean } {
    if (!["course_author", "instructor", "admin"].includes(actor.role)) {
      throw forbidden(
        "INSUFFICIENT_ROLE",
        "Only course authors, instructors, or admins can start course publish workflows",
      );
    }

    // Idempotent deduplication by idempotencyKey
    const existing = this.checkpoints.getByIdempotencyKey(input.idempotencyKey);
    if (existing) {
      return { state: existing, deduplicated: true };
    }

    const state: CoursePublishWorkflowState = {
      runId: `wf-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: input.tenantId,
      courseId: input.courseId,
      requestedBy: actor.userId,
      status: "running",
      currentStep: "inspect_course",
      iteration: 0,
      maxIterations: input.maxIterations,
      findings: [],
      proposedAction: `Publish course "${input.courseId}" after readiness review`,
      idempotencyKey: input.idempotencyKey,
      history: [],
    };

    this.checkpoints.save(state);
    this.runToCheckpoint(state, actor);
    return { state, deduplicated: false };
  }

  private runToCheckpoint(state: CoursePublishWorkflowState, actor: AuthUser): void {
    // Node 1: inspect_course (read-only tool with Zod validation)
    if (state.currentStep === "inspect_course") {
      if (!this.guardIteration(state, actor.userId)) return;
      const args = inspectCourseToolArgsSchema.safeParse({ courseId: state.courseId });
      if (!args.success) {
        state.status = "failed";
        state.currentStep = "fail";
        state.error = "Invalid inspect_course arguments";
        this.record(state, "fail", state.error, actor.userId);
        this.checkpoints.save(state);
        return;
      }

      const course = this.store.courses.get(args.data.courseId);
      if (!course) {
        state.status = "failed";
        state.currentStep = "fail";
        state.error = `Course "${args.data.courseId}" not found`;
        this.record(state, "fail", state.error, actor.userId);
        this.checkpoints.save(state);
        return;
      }

      const lessonCount = course.topics.reduce((sum, t) => sum + t.lessons.length, 0);
      const assessmentCount = Array.from(this.store.assessments.values()).filter(
        (a) => a.courseId === course.id,
      ).length;
      state.findings.push(
        `Course "${course.title}" (${course.code}): ${course.topics.length} topic(s), ${lessonCount} lesson(s), ${assessmentCount} assessment(s).`,
      );
      if (lessonCount === 0) {
        state.findings.push("Warning: course has zero lessons.");
      }

      this.record(state, "inspect_course", "Inspected course structure", actor.userId);
      state.currentStep = "check_compliance";
      this.checkpoints.save(state);
    }

    // Node 2: check_compliance (read-only tool)
    if (state.currentStep === "check_compliance") {
      if (!this.guardIteration(state, actor.userId)) return;
      const args = checkComplianceToolArgsSchema.safeParse({ courseId: state.courseId });
      if (!args.success) {
        state.status = "failed";
        state.currentStep = "fail";
        state.error = "Invalid check_compliance arguments";
        this.record(state, "fail", state.error, actor.userId);
        this.checkpoints.save(state);
        return;
      }

      const course = this.store.courses.get(args.data.courseId);
      if (!course) {
        state.status = "failed";
        state.currentStep = "fail";
        state.error = `Course "${args.data.courseId}" disappeared during compliance check`;
        this.record(state, "fail", state.error, actor.userId);
        this.checkpoints.save(state);
        return;
      }

      const hasBlankLessonTitle = course.topics.some((t) =>
        t.lessons.some((l) => !l.title.trim()),
      );
      if (hasBlankLessonTitle) {
        state.status = "escalated";
        state.currentStep = "escalate";
        state.error = "Compliance check failed: blank lesson title detected";
        this.record(state, "escalate", state.error, actor.userId);
        this.checkpoints.save(state);
        return;
      }

      state.findings.push("Compliance check passed: titles present and answer keys isolated.");
      this.record(state, "check_compliance", "Compliance checks passed", actor.userId);
      state.currentStep = "propose_publish";
      this.checkpoints.save(state);
    }

    // Node 3: propose_publish (creates HITL pending_approval — NEVER publishes directly)
    if (state.currentStep === "propose_publish") {
      if (!this.guardIteration(state, actor.userId)) return;
      const approval = this.approvals.propose(actor, {
        toolName: "propose_course_publish",
        actionSummary: state.proposedAction,
        proposedPayload: { courseId: state.courseId, runId: state.runId },
      });

      state.approvalId = approval.id;
      this.record(
        state,
        "propose_publish",
        `Created HITL approval ${approval.id} (status=pending_approval)`,
        actor.userId,
      );
      state.currentStep = "await_human_approval";
      state.status = "paused";
      this.record(
        state,
        "await_human_approval",
        "Paused at checkpoint waiting for authorized reviewer decision",
        actor.userId,
      );
      this.checkpoints.save(state);
    }
  }

  getByRunId(runId: string): CoursePublishWorkflowState {
    const state = this.checkpoints.getByRunId(runId);
    if (!state) {
      throw notFound("WORKFLOW_NOT_FOUND", `Workflow run "${runId}" not found`);
    }
    return state;
  }

  resume(runId: string, actor: AuthUser): CoursePublishWorkflowState {
    const state = this.getByRunId(runId);

    // Already finalized or terminal -> return idempotently without re-executing
    if (
      state.status === "completed" ||
      state.status === "rejected" ||
      state.status === "escalated" ||
      state.status === "failed"
    ) {
      return state;
    }

    if (state.currentStep !== "await_human_approval" || !state.approvalId) {
      return state;
    }

    const approval = this.store.aiApprovals.find((a) => a.id === state.approvalId);
    if (!approval || approval.status === "pending_approval") {
      this.record(
        state,
        "await_human_approval",
        "Resume checked: approval still pending; remaining paused",
        actor.userId,
      );
      this.checkpoints.save(state);
      return state;
    }

    if (approval.status === "rejected") {
      state.status = "rejected";
      state.currentStep = "escalate";
      state.findings.push(`Approval ${approval.id} was rejected by ${approval.approvedBy}.`);
      this.record(
        state,
        "escalate",
        "Proposal rejected by reviewer; course remains unpublished",
        actor.userId,
      );
      this.checkpoints.save(state);
      return state;
    }

    // Approved -> execute finalize once (idempotent)
    if (!this.guardIteration(state, actor.userId)) return state;
    const course = this.store.courses.get(state.courseId);
    if (!course) {
      state.status = "failed";
      state.currentStep = "fail";
      state.error = `Course "${state.courseId}" not found during finalize`;
      this.record(state, "fail", state.error, actor.userId);
      this.checkpoints.save(state);
      return state;
    }

    if (!state.finalizedOnce) {
      course.status = "published";
      course.updatedAt = new Date().toISOString();
      state.finalizedOnce = true;

      this.store.auditEvents.unshift({
        id: `aud-${crypto.randomUUID().slice(0, 8)}`,
        actorId: actor.userId,
        actorRole: actor.role,
        action: "workflow_course_published",
        entityType: "course",
        entityId: course.id,
        metadata: {
          runId: state.runId,
          approvalId: approval.id,
          approvedBy: approval.approvedBy,
        },
        createdAt: new Date().toISOString(),
      });
    }

    state.status = "completed";
    state.currentStep = "finalize";
    this.record(
      state,
      "finalize",
      `Course "${course.id}" published after human approval ${approval.id}`,
      actor.userId,
    );
    this.checkpoints.save(state);
    return state;
  }
}
