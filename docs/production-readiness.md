# EduSphere — Production Readiness & Go-Live Sign-Off

## 1. Architecture Summary
EduSphere is a modular monorepo comprising:
- **Web Frontend (`apps/web/`):** Next.js App Router + TypeScript + Tailwind CSS (standalone production build) covering Learner, Instructor, Course Author, Assessor, and Administrator workflows plus a collapsible AI Study & Author Assistant.
- **Core REST & Agent API (`apps/api/`):** Express + TypeScript modular `/api/v1` API acting as the system of record for auth, RBAC/ownership policies, courses, progress, assessments, grading state machine, certificates, EdTech integrations, MCP tools, HITL approvals, and observability (`/health`, `/ready`, `/metrics`, `/api/v1/metrics`).
- **Python Analytics & RAG Service (`services/python-analytics/`):** FastAPI + Pydantic service providing deterministic MCQ/rubric grading, CSV roster/question imports, certificate payload preparation, cohort/at-risk analytics, and tenant/role-scoped retrieval.
- **Data & Runtime (`apps/api/db/migrations/`, `infra/`):** PostgreSQL + `pgvector` schema (`001`–`003`), Redis, multi-stage non-root Dockerfiles, isolated Compose networks (`frontend_net`, `backend_net`), and backup/restore/smoke-check scripts.

---

## 2. Capstone Security Invariants
All four core Capstone invariants are enforced server-side and verified by automated tests:
1. **No unauthorized lesson unlock:** `POST /api/v1/progress/complete` enforces enrollment (`403 NOT_ENROLLED`) and prerequisite completion (`409 PREREQUISITE_NOT_MET`).
2. **No attempt limit bypass:** `POST /api/v1/assessments/:id/attempts` enforces `maxAttempts` (`409 ATTEMPT_LIMIT_REACHED`), deadlines (`409 DEADLINE_PASSED`), and idempotency keys; submitted attempts are immutable.
3. **No grade tampering:** Answer keys are stripped from learner views; MCQ grading is deterministic server-side; rubric grading validates bounded scores and authorized grader roles (`assessor`/`instructor`/`admin`).
4. **No fake certificate issuance:** `POST /api/v1/certificates/issue` validates completion and passing scores server-side (`409 NOT_ELIGIBLE`); public verification (`/api/v1/certificates/verify/:code`) checks server-stored records.

Additional AI & integration safeguards:
- Direct and indirect prompt-injection defense (`403 PROMPT_INJECTION_BLOCKED`), PII/secret redaction, unlisted tool rejection (`403 TOOL_NOT_ALLOWED`), per-user/IP rate limiting (`429 RATE_LIMITED`), HITL approval gates (`pending_approval`), and HMAC-SHA256 webhook signature verification (`401 INVALID_WEBHOOK_SIGNATURE`).

---

## 3. Verification & Quality Gates
Run the full local/CI verification suite before release:

```bash
npm.cmd run typecheck
npm.cmd run build:api
npm.cmd run build:web
npm.cmd run eval:ai
npm.cmd test
pytest services/python-analytics -v
```

---

## 4. Known Limitations (Sandbox Scope)
- **Default In-Memory Store:** `apps/api` defaults to a seeded in-memory store when `DATABASE_URL` is unset so local dev and Vitest suites run with zero external dependencies; SQL migrations (`001`–`003`) and `pg` pool/retrieval adapters are ready for live PostgreSQL + `pgvector` deployment.
- **Deterministic Mock AI & Sandbox Integrations:** `AI_PROVIDER=mock` and sandbox payment/video/storage/email adapters use deterministic local implementations with zero paid credentials.
- **Synthetic Data Only:** All seeded accounts, courses, cohort metrics, and certificates are synthetic.

---

## 5. Final Go-Live Checklist
- [x] TypeScript typecheck passes across workspaces (`npm run typecheck`)
- [x] Production builds succeed (`npm run build:api`, `npm run build:web`)
- [x] Automated API, Web, and Python test suites pass (`npm test`, `pytest`)
- [x] Deterministic AI safety & quality gate passes (`npm run eval:ai`)
- [x] Incident simulations (`INC-01`–`INC-04`) verified in automated tests
- [x] OpenAPI 3.1 spec, Postman collection, runbooks, and backup/restore scripts committed
- [ ] Configure production secrets (`JWT_SECRET`, `DATABASE_URL`, `REDIS_URL`, `INTEGRATION_WEBHOOK_SECRET`) in target secret manager (never commit `.env`)
- [ ] Run `001`–`003` SQL migrations against target PostgreSQL + `pgvector` instance and execute `./infra/scripts/smoke-check.sh`
