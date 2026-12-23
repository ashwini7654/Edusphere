import crypto from "node:crypto";
import { conflict, notFound } from "../../lib/errors";
import type { InMemoryStore } from "../../lib/store";
import type { AuthUser } from "../../types/express";
import { redactSensitiveData } from "./guardrails";
import { authorizeAiToolCall } from "./toolAllowlist";

export type ApprovalStatus = "pending_approval" | "approved" | "rejected";

export interface AiApprovalRecord {
  id: string;
  toolName: string;
  actionSummary: string;
  proposedPayload: Record<string, unknown>;
  status: ApprovalStatus;
  requestedBy: string;
  requestedByRole: string;
  createdAt: string;
  approvedBy?: string;
  decidedAt?: string;
  decisionNote?: string;
}

export class AiApprovalsService {
  constructor(private readonly store: InMemoryStore) {}

  propose(
    actor: AuthUser,
    input: {
      toolName: string;
      actionSummary: string;
      proposedPayload: Record<string, unknown>;
    },
  ): AiApprovalRecord {
    const tool = authorizeAiToolCall(input.toolName, actor.role);
    const now = new Date().toISOString();

    const record: AiApprovalRecord = {
      id: `apr-${crypto.randomUUID().slice(0, 8)}`,
      toolName: tool.name,
      actionSummary: redactSensitiveData(input.actionSummary),
      proposedPayload: input.proposedPayload,
      status: "pending_approval",
      requestedBy: actor.userId,
      requestedByRole: actor.role,
      createdAt: now,
    };

    this.store.aiApprovals.unshift(record);
    this.store.auditEvents.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      actorId: actor.userId,
      actorRole: actor.role,
      action: "ai_action_proposed",
      entityType: "ai_approval",
      entityId: record.id,
      metadata: { toolName: tool.name, status: record.status },
      createdAt: now,
    });

    return record;
  }

  list(status?: ApprovalStatus): AiApprovalRecord[] {
    return status
      ? this.store.aiApprovals.filter((a) => a.status === status)
      : [...this.store.aiApprovals];
  }

  decide(
    approvalId: string,
    reviewer: AuthUser,
    decision: "approved" | "rejected",
    decisionNote?: string,
  ): AiApprovalRecord {
    const record = this.store.aiApprovals.find((a) => a.id === approvalId);
    if (!record) {
      throw notFound("APPROVAL_NOT_FOUND", `Approval "${approvalId}" not found`);
    }
    if (record.status !== "pending_approval") {
      throw conflict(
        "APPROVAL_ALREADY_DECIDED",
        `Approval "${approvalId}" has already been ${record.status}`,
      );
    }

    const now = new Date().toISOString();
    record.status = decision;
    record.approvedBy = reviewer.userId;
    record.decidedAt = now;
    if (decisionNote) {
      record.decisionNote = redactSensitiveData(decisionNote);
    }

    this.store.auditEvents.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      actorId: reviewer.userId,
      actorRole: reviewer.role,
      action: `ai_action_${decision}`,
      entityType: "ai_approval",
      entityId: record.id,
      metadata: { toolName: record.toolName, approvedBy: reviewer.userId },
      createdAt: now,
    });

    return record;
  }
}
