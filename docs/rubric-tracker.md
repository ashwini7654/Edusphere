# EduSphere (Orion LMS) — Rubric Tracker & Security Invariants

## 1. Scoring Summary (100 Points)

| Category | Weight | Status |
| :--- | :---: | :--- |
| **Functional Completeness** | 30 | Active (`apps/web` + modular `/api/v1` REST APIs + transactional `PgPersistenceService` + BullMQ worker) |
| **Architecture & System Design** | 25 | Active (Layered Express modules, provider-agnostic AI, Next.js App Router) |
| **Code Quality & Maintainability** | 15 | Active (Strict TS, Zod DTOs, uniform envelopes, `X-Request-Id`) |
| **Testing & Error Handling** | 15 | Active (Vitest + Supertest for `apps/api`, Vitest + RTL for `apps/web`) |
| **Documentation & Demo Readiness** | 15 | Active (`architecture.md`, `web-frontend.md`, `backend-api.md`) |
| **Total** | **100** | — |

---

## 2. 15 Mandatory Areas Mapped to the Rubric

Status legend: `[ ]` Not started · `[~]` Implemented (DB/infra persistence pending) · `[x]` Complete

| # | Handbook Area | Primary Rubric Category | Current Evidence | Status |
| :---: | :--- | :--- | :--- | :---: |
| 1 | **LMS learner and author frontend** *(+ AI UX extension)* | Functional / Docs | `apps/web` routes (`/dashboard`, `/courses`, lesson player, assessment runner, assignment submit, `/author/courses`, `/admin/reports`, `/certificates`, `/settings`, `/login`, `/signup`) + `AiAssistantPanel` | [x] |
| 2 | **LMS backend APIs** *(+ LLM orchestration extension)* | Functional / Architecture | `apps/api` modular `/api/v1` REST APIs + `AiProvider`/`MockAiProvider`, versioned prompts, timeout/retry, `503 AI_DISABLED` | [x] |
| 3 | **Learning data model** *(+ AI-ready pgvector retrieval)* | Architecture | Idempotent SQL migrations (`001`–`003`, 19 tables + `pgvector`), `DatabasePool`, transactional `migrate.ts`, tenant/role-aware retrieval + security tests | [x] |
| 4 | **Learning authorization** *(+ AI security & responsible access)* | Functional / Security | Centralized `policy.ts` (`NOT_COURSE_OWNER`, `NOT_ENROLLED`, prereqs, attempts, certs), AI guardrails/redaction, tool allowlist, `429` rate limit, HITL approvals + threat model & security tests | [x] |
| 5 | **Python grading and content utilities** *(+ AI data pipeline)* | Functional / Code Quality | FastAPI endpoints (`/grading/mcq`, `/grading/rubric`, `/imports/csv`, `/certificates/prepare`, `/pipeline/ingest`), fixtures, 1,000-item benchmark, and pytest suite | [x] |
| 6 | **FastAPI learning analytics** *(+ model/retrieval service)* | Architecture / Functional | `/analytics/cohort`, `/analytics/learner`, `/ai/retrieve-and-answer` (DI, `Semaphore`, timeout/retry, `429`, fallback), `/metrics`, transparent at-risk rules & pytest suite | [x] |
| 7 | **Progress and assessment engine** *(+ stateful agentic workflow)* | Functional / Security | Centralized `engine.ts` (prereqs, deadlines, idempotency, grading state machine, re-evaluation audits, cert evaluator) + `/api/v1/agent/*` stateful HITL Course Publish workflow & tests | [x] |
| 8 | **EdTech integrations** *(+ tool calling & MCP)* | Architecture | Sandbox adapters (video HMAC playback, storage presign checks, `.ics`/email outbox, payment idempotency + HMAC webhook) + `/api/v1/mcp/*` Zod-validated tool registry & tests | [x] |
| 9 | **Docker LMS environment** *(+ containerized AI runtime)* | Architecture | Multi-stage non-root Dockerfiles (`api`, `web` standalone, `analytics`), `.dockerignore`, isolated Compose networks (`frontend_net`/`backend_net`), resource limits, healthchecks, externalized AI flags & docs | [x] |
| 10 | **Git and course-content governance** *(+ versioned prompts)* | Code Quality / Docs | `.github/CODEOWNERS`, `.github/pull_request_template.md`, `docs/governance.md`, `promptRegistry.ts` (`1.0.0`/`1.1.0` + env rollback), `npm run eval:ai` golden suite & tests | [x] |
| 11 | **LMS CI/CD** *(+ AI quality gates)* | Testing / Architecture | `.github/workflows/ci.yml` (`node-checks`, `python-checks`, `security-and-compose`, `docker-build-check`, `eval:ai` gate) + `release.yml` + `docs/ci-cd.md` | [x] |
| 12 | **Learning workflow testing** *(+ AI evaluation & regression)* | Testing & Error Handling | `workflow-regression.test.ts` (grading, prereqs, attempts, deadlines, idempotency, cert forgery) + expanded 7-case `evalRunner.ts` (`eval:ai`) + `docs/testing-and-ai-eval.md` (with human rubric) | [x] |
| 13 | **LMS API documentation** *(+ AI/agent tool docs)* | Docs & Demo | `docs/backend-api.md`, `docs/api/openapi.yaml` (OpenAPI 3.1.0), Postman collection + local environment, `docs/api/README.md` | [x] |
| 14 | **LMS deployment** *(+ production AI observability)* | Architecture / Docs | `observability/metrics.ts` (`GET /metrics` & `/api/v1/metrics` JSON + Prometheus), `/ready` degradation, `backup-db.sh`/`restore-db.sh`/`smoke-check.sh`, `docs/deployment-and-observability.md` & tests | [x] |
| 15 | **LMS incident simulation** *(+ agentic incident response)* | Testing / Error Handling | `incident-simulation.test.ts` (`INC-01`–`INC-04` simulations), `docs/incident-runbooks.md` (with RCA template), `docs/production-readiness.md` | [x] |

---

## 3. Capstone Security Invariants

Status reflects server-side enforcement in `apps/api` (`InMemoryStore` for zero-dependency test runs + `PgPersistenceService` with `BEGIN`/`SELECT ... FOR UPDATE`/`COMMIT` when `DATABASE_URL` is configured):

- [x] **No unauthorized lesson unlock** — `POST /api/v1/progress/complete` and `PgPersistenceService.completeLessonTx` reject unenrolled callers (`403`) and unmet prerequisites (`409 PREREQUISITE_NOT_MET`).
- [x] **No attempt limit bypass** — `POST /api/v1/assessments/:id/attempts` and `PgPersistenceService.startAttemptTx` enforce `maxAttempts` (`409 ATTEMPT_LIMIT_REACHED`); submitted attempts are immutable (`409 ATTEMPT_ALREADY_SUBMITTED`).
- [x] **No grade tampering** — Answer keys stripped from learner responses; MCQ grading is deterministic server-side; assignment grading validates rubric criteria & max points (`assessor`/`instructor`/`admin` only).
- [x] **No fake certificate issuance** — `POST /api/v1/certificates/issue` and `PgPersistenceService.issueCertificateTx` verify lesson completion and passing assessments (`409 NOT_ELIGIBLE`); public verification checks server-stored records.

### Supporting Security Hygiene
- [x] Zero hardcoded production secrets or real PII (`.env` gitignored; ephemeral dev/test JWT fallback).
- [x] `helmet`, CORS with credentials, `HttpOnly` + `SameSite=Lax` cookies, `scrypt` + `timingSafeEqual` password verification.
- [~] Parameterized SQL migrations & `pgvector` retrieval (`001`–`003` + `retrieveAuthorizedChunksPg`); live DB repository swap pending.
- [x] CSV formula-injection neutralization (`sanitize_csv_cell` in `services/python-analytics/app/csv_import.py`).
- [x] Tenant- and role-aware retrieval filters (`tenant_id`, `allowed_roles`, `deleted_at`, `retention_until`) covered by unit security tests.
