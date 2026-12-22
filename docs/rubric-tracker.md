# EduSphere (Orion LMS) — Rubric Tracker & Security Invariants

## 1. Scoring Summary (100 Points)

| Category | Weight | Status |
| :--- | :---: | :--- |
| **Functional Completeness** | 30 | In Progress (Scaffolded) |
| **Architecture & System Design** | 25 | In Progress (Scaffolded) |
| **Code Quality & Maintainability** | 15 | In Progress (Scaffolded) |
| **Testing & Error Handling** | 15 | In Progress (Scaffolded) |
| **Documentation & Demo Readiness** | 15 | In Progress (Scaffolded) |
| **Total** | **100** | — |

---

## 2. 15 Mandatory Areas Mapped to the Rubric

| # | Mandatory Area | Primary Rubric Category | Planned Artifacts / Evidence | Status |
| :---: | :--- | :--- | :--- | :---: |
| 1 | **Authentication, Sessions & Token Lifecycle** | Functional / Architecture | Secure login/logout, hashed passwords, token rotation, HTTP-only cookies/JWT | [ ] |
| 2 | **RBAC & Resource-Level Authorization** | Functional / Architecture | Role middleware (`Learner`, `Instructor`, `Course Author`, `Assessor`, `Administrator`) + ownership checks | [ ] |
| 3 | **Course Authoring, Modules & Versioning** | Functional | Draft/publish lifecycle, immutable published snapshots, prerequisite graph | [ ] |
| 4 | **Catalog, Enrollment & Cohort Management** | Functional | Course discovery, enrollment transactions, instructor cohort assignment | [ ] |
| 5 | **Lesson Progression & Unlock Rules** | Functional / Security | Server-verified sequential & prerequisite gating, completion tracking | [ ] |
| 6 | **Question Bank & Assessment Authoring** | Functional | Multiple item types, hidden answer keys, rubrics, time & attempt limits | [ ] |
| 7 | **Timed Assessment Attempts & Submission** | Functional / Testing | Atomic attempt counter, deadline enforcement, idempotent submit | [ ] |
| 8 | **Grading, Rubric Evaluation & Moderation** | Functional / Code Quality | Auto-grading + assessor manual grading, moderation workflow, append-only revisions | [ ] |
| 9 | **Certificate Issuance & Public Verification** | Functional / Security | Eligibility verification, signed tokens, verification endpoint, revocation | [ ] |
| 10 | **CSV Import / Export Pipelines** | Architecture / Testing | FastAPI streaming validation, row-level errors, formula-injection sanitization | [ ] |
| 11 | **Learning Analytics & Dashboards** | Functional / Architecture | Completion funnels, item difficulty, at-risk signals via Python service | [ ] |
| 12 | **AI Study Assistant & RAG Retrieval** | Architecture / Functional | `pgvector` chunk indexing, ACL-scoped citations, `AI_PROVIDER=mock` default | [ ] |
| 13 | **Async Jobs, Caching & Resilience** | Architecture / Error Handling | Redis + BullMQ queues, retries/backoff, rate limits, `/health` & `/ready` probes | [ ] |
| 14 | **Automated Testing, Validation & Observability** | Testing & Error Handling / Code Quality | Unit/integration/security tests (`apps/api`, `services/python-analytics`, `apps/web`), structured logs, error envelope | [ ] |
| 15 | **Documentation, Infra & Demo Polish** | Docs & Demo | `README.md`, `docs/architecture.md`, `infra/docker-compose.yml`, synthetic seed data, demo script | [ ] |

---

## 3. Capstone Security Invariants

These invariants are **non-negotiable** and must be enforced server-side in `apps/api` (never trusted from client payloads or browser state) and covered by negative tests:

- [ ] **No unauthorized lesson unlock**
  - Learners cannot access, stream, download, or mark complete any lesson whose prerequisites are unmet or whose course enrollment is inactive/unauthorized.
  - Prerequisite evaluation executes against authoritative PostgreSQL records inside the request transaction.
- [ ] **No attempt limit bypass**
  - Learners cannot start or submit assessment attempts beyond `max_attempts`, outside the availability window, or after the server-recorded expiration timestamp.
  - Concurrent start/submit requests are serialized via DB transaction/locking and idempotency checks so race conditions cannot mint extra attempts.
- [ ] **No grade tampering**
  - Learners and unauthorized roles cannot submit, modify, or spoof scores, rubric weights, pass flags, or grading status fields (mass-assignment protection + strict DTO schemas).
  - Answer keys are stripped from all learner-facing responses.
  - Finalized grades are immutable in place; adjustments require an authorized Assessor/Admin role and produce an append-only audit entry with reason and actor ID.
- [ ] **No fake certificate issuance**
  - Certificates can only be issued by `apps/api` after server-side verification of enrollment, required lesson completions, and passing finalized grades.
  - Certificate verification uses cryptographically signed/opaque server-stored tokens and checks revocation status; client-supplied PDFs, scores, or completion booleans are ignored.

### Supporting Security Hygiene
- [ ] Zero hardcoded secrets, API keys, or real PII anywhere in git history (`.env` gitignored; `.env.example` uses safe placeholders).
- [ ] Parameterized SQL / ORM queries only; strict CORS, security headers, and rate limiting on auth/submission routes.
- [ ] CSV exports neutralize leading formula characters (`=`, `+`, `-`, `@`, `\t`, `\r`).
- [ ] Vector/RAG retrieval always filters by the caller's authorized `course_id` and published `version_id`.
- [ ] Internal calls to `services/python-analytics` authenticate with `INTERNAL_SERVICE_TOKEN` and validate inputs/outputs with Pydantic.
