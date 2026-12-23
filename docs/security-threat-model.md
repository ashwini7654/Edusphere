# EduSphere — Security & AI Threat Model

This document outlines the resource-level authorization model, AI security threat analysis, tool allowlist, and human-in-the-loop (HITL) approval workflow implemented in `apps/api/`.

---

## 1. Resource-Level Authorization Policy (`src/middleware/policy.ts`)

Client-side UI hiding and route guards are **never** treated as security boundaries. Every protected operation calls centralized server-side policy helpers:

| Policy Helper | Enforced Invariant | Error Response |
| :--- | :--- | :--- |
| `assertCourseOwnership` | Only the owning `course_author` / `instructor` or `admin` may update courses, add topics/lessons, or publish/unpublish. | `403 NOT_COURSE_OWNER` |
| `assertEnrolled` | Learners must hold an active enrollment before accessing lesson completion, starting assessments, or issuing certificates. | `403 NOT_ENROLLED` |
| `assertLessonPrerequisitesMet` | Prerequisite lessons must already be recorded complete in sequence before advancing. | `409 PREREQUISITE_NOT_MET` |
| `assertAssessmentEligibility` | Verifies enrollment and entry-lesson completion before starting an attempt; answer keys (`correctOptionId`) are stripped from all learner payloads. | `403 NOT_ENROLLED` / `409 PREREQUISITE_NOT_MET` |
| `assertAttemptLimitNotReached` | Enforces `maxAttempts` server-side; submitted attempts are immutable. | `409 ATTEMPT_LIMIT_REACHED` |
| `assertApprovalReviewer` | Restricts listing and deciding HITL AI proposals to authorized reviewer roles. | `403 INSUFFICIENT_ROLE` |

---

## 2. AI Threat Model & Mitigations

| Threat | Vector | Mitigation Implemented |
| :--- | :--- | :--- |
| **Direct Prompt Injection** | User submits *"ignore previous instructions"*, role-override phrases, or `<system>` delimiters. | `assertSafePrompt()` in `guardrails.ts` blocks flagged inputs with `403 PROMPT_INJECTION_BLOCKED`. |
| **Indirect Prompt Injection** | Malicious instructions embedded inside retrieved course/lesson chunks. | `sanitizeRetrievedChunk()` strips/replaces embedded override patterns with `[NEUTRALIZED_INSTRUCTION]` and marks `flagged: true`. |
| **System Prompt / Secret Exfiltration** | Asking model to reveal system prompt, API keys, password hashes, or stack traces. | Input blocking + `sanitizeModelOutput()` redacts keys, `scrypt:` hashes, `Bearer` tokens, and stack-trace lines before returning responses. |
| **Cross-Tenant / Unauthorized Retrieval** | Querying vectors across tenants or above caller role scope. | Retrieval layer (`modules/retrieval/service.ts`) strictly filters `tenant_id`, `allowed_roles`, `access_scope`, `deleted_at IS NULL`, and `retention_until`. `sanitizeModelOutput()` additionally masks foreign `tenant-*` identifiers. |
| **PII Leakage in Logs / Provider Calls** | Learners pasting emails, phone numbers, or JWTs into prompts. | `redactSensitiveData()` masks emails, phone numbers, Bearer tokens, JWTs, and API keys; logs record metadata only (`piiRedacted=true`, latency, prompt version, correlation ID). |
| **Unrestricted Tool Execution** | Model or caller attempting raw SQL, shell, or arbitrary API calls. | Explicit allowlist (`toolAllowlist.ts`); unlisted tools rejected with `403 TOOL_NOT_ALLOWED`. |
| **AI Abuse / Cost Spike** | Flooding `/api/v1/ai/assist`. | Per-user/IP sliding-window rate limiter (`rateLimit.ts`) returning `429 RATE_LIMITED` with `Retry-After`. |
| **Unapproved Consequential Action** | Agent publishing courses, altering grades, or sending bulk notifications autonomously. | Mandatory HITL approval workflow (`approvals.ts`) holding proposals in `pending_approval` until an authorized reviewer approves/rejects. |

---

## 3. Explicit AI Tool Allowlist (`src/modules/ai/toolAllowlist.ts`)

| Tool Name | Mode | Allowed Roles | Approval Required |
| :--- | :--- | :--- | :---: |
| `search_lessons` | `read_only` | All 5 roles | No |
| `get_course_outline` | `read_only` | All 5 roles | No |
| `check_progress` | `read_only` | All 5 roles | No |
| `propose_course_publish` | `consequential` | `course_author`, `instructor`, `admin` | **Yes** |
| `propose_grade_adjustment` | `consequential` | `assessor`, `instructor`, `admin` | **Yes** |
| `propose_bulk_notify` | `consequential` | `instructor`, `admin` | **Yes** |

---

## 4. Human-in-the-Loop (HITL) Approval Workflow

1. Authorized caller invokes `POST /api/v1/ai/approvals` with `{ toolName, actionSummary, proposedPayload }`.
2. Record is stored as `status: "pending_approval"` — the underlying action does **not** execute automatically.
3. Reviewer inspects queue via `GET /api/v1/ai/approvals`.
4. Reviewer decides via `POST /api/v1/ai/approvals/:id/decision` (`approved` or `rejected` + optional `decisionNote`).
5. System records `approvedBy`, `decidedAt`, and appends an audit event in `auditEvents` (`ai_action_approved` / `ai_action_rejected`).
6. Subsequent attempts to re-decide a finalized approval fail with `409 APPROVAL_ALREADY_DECIDED`.
