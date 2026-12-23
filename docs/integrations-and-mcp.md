# EduSphere — EdTech Integrations & MCP Tool Registry

All external integrations use deterministic **local/sandbox adapters** (`apps/api/src/modules/integrations/`) requiring zero paid API keys or real credentials.

---

## 1. EdTech Sandbox Adapters (`/api/v1/integrations`)

| Endpoint | Adapter | Security & Resilience |
| :--- | :--- | :--- |
| `GET /api/v1/integrations/video/:courseId/:lessonId/playback` | `VideoSandboxAdapter` | Verifies enrollment (`403 NOT_ENROLLED`); returns HMAC-SHA256 signed time-limited mock HLS URL (`exp`, `sig`). |
| `POST /api/v1/integrations/storage/presign` | `StorageSandboxAdapter` | Allowlists MIME types (`400 INVALID_FILE_TYPE`), caps file size at `25 MB` (`400 FILE_TOO_LARGE`), sanitizes filename, signs upload/download URLs. |
| `POST /api/v1/integrations/calendar/invite` | `EmailCalendarSandbox` | Generates RFC-5545 `.ics` calendar invite (`text/calendar`) and queues transactional emails in an inspectable in-memory outbox. |
| `POST /api/v1/integrations/payments/checkout` | `PaymentSandboxAdapter` | Creates sandbox checkout session deduplicated by `idempotencyKey`. |
| `POST /api/v1/integrations/payments/webhook` | `PaymentSandboxAdapter` | Verifies `x-edusphere-signature` via HMAC-SHA256 + `timingSafeEqual` (`401 INVALID_WEBHOOK_SIGNATURE`); deduplicates `eventId` so replayed webhooks never double-enroll. |

---

## 2. MCP-Compatible Tool Registry (`/api/v1/mcp`)

Implemented in `apps/api/src/modules/mcp/registry.ts`. Every tool exports a machine-readable JSON schema, role allowlist, `read_only` vs `write` mode, timeout budget, and error contract. Both **inputs** and **outputs** are validated with Zod, and every call appends an audit entry to `auditEvents`.

| Tool Name | Mode | Allowed Roles | Requires HITL Approval |
| :--- | :--- | :--- | :---: |
| `edusphere_search_courses` | `read_only` | All 5 roles | No |
| `edusphere_get_learner_progress` | `read_only` | `learner` (self only), `instructor`, `assessor`, `admin` | No |
| `edusphere_request_course_publish` | `write` | `course_author`, `instructor`, `admin` | **Yes** (`pending_approval`) |

### Security Boundaries
- Arbitrary SQL, shell, URL-fetch, or unregistered tools are strictly rejected with `403 TOOL_NOT_ALLOWED`.
- Learners cannot inspect other learners' progress (`403 FORBIDDEN`).
- Write tools **never mutate courses or grades directly**; they create a `pending_approval` record via `AiApprovalsService` deduplicated by `idempotencyKey`.

### Endpoints
- `GET /api/v1/mcp/tools` — list tool definitions & JSON schemas.
- `POST /api/v1/mcp/tools/call` — invoke an allowlisted tool with `{ toolName, arguments }`.
