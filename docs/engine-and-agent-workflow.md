# EduSphere — Progress Engine & Stateful Agent Workflow

This document details the deterministic domain engine (`apps/api/src/modules/engine/engine.ts`) and the bounded LangGraph-style Course Publish agent workflow (`apps/api/src/modules/agent/`).

---

## 1. Grading State Machine

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> submitted
    submitted --> grading
    grading --> graded
    graded --> reevaluation_requested
    reevaluation_requested --> reevaluated
    reevaluated --> reevaluation_requested
```

- Illegal transitions (e.g. `draft → graded`) throw `409 INVALID_STATE_TRANSITION`.
- Re-evaluations require `assessor`, `instructor`, or `admin` role, validate `[0, maxScore]`, preserve `previousScore`, and append a `grade_reevaluated` entry to `auditEvents`.
- **Single source of truth:** `evaluateCertificateEligibility()` returns `{ eligible, reasons[], completedLessons, requiredLessons, bestScore, passingScore }` for both UI display and server issuance checks.

---

## 2. Course Publish & Readiness Review Agent Workflow

```mermaid
flowchart TD
    Start["POST /api/v1/agent/workflows/course-publish"]
    Inspect["inspect_course (read-only)"]
    Compliance["check_compliance (read-only)"]
    Propose["propose_publish (creates HITL pending_approval)"]
    Pause["await_human_approval (paused checkpoint)"]
    Resume["POST /api/v1/agent/workflows/:runId/resume"]
    Finalize["finalize (publishes course once, idempotent)"]
    Escalate["escalate (rejected / MAX_ITERATIONS_EXCEEDED)"]
    Fail["fail (invalid args / missing course)"]

    Start --> Inspect
    Inspect -->|"OK"| Compliance
    Inspect -->|"Error"| Fail
    Compliance -->|"OK"| Propose
    Compliance -->|"Blank title / issue"| Escalate
    Propose --> Pause
    Pause --> Resume
    Resume -->|"Still pending"| Pause
    Resume -->|"Approved"| Finalize
    Resume -->|"Rejected"| Escalate
```

### Checkpointing, Idempotency & Bounds
- **Idempotency:** Repeating `POST /api/v1/agent/workflows/course-publish` with the same `idempotencyKey` returns the existing `runId` (`200`, `meta.deduplicated: true`).
- **Finalize-once guard:** `finalizedOnce` prevents duplicate course publishes or duplicate `workflow_course_published` audit entries on resume retries.
- **Iteration guard:** Every node transition increments `iteration`; exceeding `maxIterations` cleanly transitions to `escalated` with `MAX_ITERATIONS_EXCEEDED`.
- **No autonomous publish:** `propose_publish` only creates a `pending_approval` record via `AiApprovalsService`; publishing occurs strictly after an authorized reviewer approves.

---

## 3. Endpoints

| Method & Path | Purpose |
| :--- | :--- |
| `POST /api/v1/agent/workflows/course-publish` | Start or idempotently retrieve a Course Publish review run |
| `GET /api/v1/agent/workflows/:runId` | Inspect typed state, findings, approval link, and transition history |
| `POST /api/v1/agent/workflows/:runId/resume` | Resume from checkpoint after reviewer decision |

### Example Request
```json
{
  "courseId": "authoring-studio-draft",
  "idempotencyKey": "publish-aut-110-v1",
  "tenantId": "tenant-orion",
  "maxIterations": 6
}
```
