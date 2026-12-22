# EduSphere (Orion LMS) — Architecture

## 1. High-Level Topology

```mermaid
flowchart LR
    User["Users (Learner, Instructor, Author, Assessor, Admin)"]
    Web["apps/web\nNext.js App Router\n:3000"]
    API["apps/api\nExpress + TypeScript API\n(System of Record)\n:4000"]
    Py["services/python-analytics\nFastAPI + Pydantic\n(Grading, CSV, Analytics, RAG)\n:8000"]
    PG[("PostgreSQL + pgvector\n:5432")]
    Redis[("Redis + BullMQ\n:6379")]

    User --> Web
    Web -->|"REST + Cookie/JWT Auth"| API
    API -->|"Read/Write Transactions"| PG
    API -->|"Queues, Rate Limits, Cache"| Redis
    API -->|"Internal Token / Signed Jobs"| Py
    Py -.->|"Vector Similarity & Read-Only Queries"| PG
```

---

## 2. Service Boundaries

### `apps/web` — Next.js App Router + TypeScript + Tailwind CSS (`:3000`)
- Renders role-appropriate workspaces (Learner catalog/player, Course Author studio, Assessor grading queue, Instructor cohort dashboard, Admin console).
- Enforces **UX-level** validation and navigation guards only. Never treated as a security boundary.
- Communicates exclusively with `apps/api` via typed HTTP clients; never connects directly to PostgreSQL, Redis, or `services/python-analytics`.

### `apps/api` — Node.js + Express + TypeScript (`:4000`)
- **Single System of Record** for all transactional domain writes.
- Enforces authentication, RBAC/ABAC authorization, rate limiting, CSRF/CORS policies, input validation, idempotency, and audit logging.
- Owns critical integrity rules:
  - Sequential/prerequisite lesson unlocking.
  - Assessment attempt window, timer, and maximum-attempt enforcement.
  - Grade finalization, moderation approval, and immutability once published.
  - Signed certificate issuance and revocation checks.
- Dispatches asynchronous work (document chunking, embedding generation, CSV batch jobs, cohort rollups, notification delivery) through **Redis + BullMQ**.

### `services/python-analytics` — Python 3 + FastAPI + Pydantic (`:8000`)
- **Compute, analytics, and retrieval service** invoked by `apps/api` (never exposed directly to unauthenticated browsers).
- Responsibilities:
  - **Grading helpers**: Deterministic objective scoring checks, rubric normalization, plagiarism/similarity hooks, and statistical item analysis (difficulty/discrimination indices).
  - **CSV pipelines**: Streaming validation, schema checks, and safe export generation (formula-injection hardened) for rosters, submissions, and gradebooks.
  - **Analytics**: Cohort completion funnels, mastery heatmaps, pacing anomalies, and at-risk learner signals.
  - **AI / RAG retrieval**: Document chunking, embedding orchestration (`pgvector`), grounded Q&A citations, and deterministic `AI_PROVIDER=mock` mode for local/CI runs.
- Does **not** finalize grades, unlock lessons, or issue certificates directly—returns structured, Pydantic-validated results for `apps/api` to verify and commit.

### PostgreSQL + `pgvector` (`:5432`)
- Authoritative relational persistence with foreign keys, unique constraints, check constraints, and transactional isolation for attempt counters, submissions, and ledger-style grade revisions.
- `pgvector` stores lesson/resource chunk embeddings alongside tenant/course ACL metadata so retrieval queries are always filtered by authorized enrollment scope.

### Redis + BullMQ (`:6379`)
- Backing store for asynchronous **BullMQ** queues (retries with exponential backoff, dead-letter tracking, idempotent job IDs).
- Supports sliding-window rate limiting, ephemeral session/revocation caches, and short-lived idempotency keys.

---

## 3. Entity Ownership Matrix

| Domain Entity / Table Group | Authoritative Writer | Permitted Readers | Notes |
| :--- | :--- | :--- | :--- |
| Users, Roles, Credentials, Sessions | `apps/api` | `apps/api` | Password hashes & refresh tokens never leave `apps/api`. |
| Courses, Versions, Modules, Lessons, Prerequisites | `apps/api` | `apps/api`, `python-analytics` (read-only/via API) | Published snapshots immutable; edits create drafts/versions. |
| Enrollments & Lesson Unlock State | `apps/api` | `apps/api`, `python-analytics` (aggregates) | Unlock checks evaluated server-side in a DB transaction. |
| Question Banks & Assessment Definitions | `apps/api` | `apps/api` | Answer keys never serialized to Learner responses. |
| Assessment Attempts & Responses | `apps/api` | `apps/api`, `python-analytics` (grading/stats) | Attempt creation locks row / enforces `max_attempts` atomically. |
| Grades, Rubric Scores & Moderation Events | `apps/api` | `apps/api`, `python-analytics` (analytics) | Append-only grade audit trail; Python only proposes drafts. |
| Certificates & Verification Tokens | `apps/api` | `apps/api` (public verify endpoint by token) | Issued only when server confirms all completion/pass invariants. |
| Document Chunks & Vector Embeddings (`pgvector`) | `python-analytics` (triggered by `apps/api` job) | `python-analytics` (scoped by course/enrollment) | Always indexed with `course_id` and `version_id` for safe pruning. |
| Analytics Snapshots & Export Artifacts | `python-analytics` / BullMQ workers | `apps/api` | Derived, rebuildable views; never a source of truth for grades. |
| Audit Logs & Security Events | `apps/api` | `apps/api` (Admin only) | Append-only records for sensitive actions & state transitions. |

---

## 4. Core Architectural Trade-Offs

| Decision | Benefit | Trade-Off / Mitigation |
| :--- | :--- | :--- |
| **Express API as single system of record + FastAPI as compute worker** | Clean separation between transactional security invariants and Python's data/AI ecosystem. Avoids dual-write corruption. | Extra internal HTTP/queue hop and contract duplication. Mitigated with explicit Pydantic/TS schemas and internal auth tokens. |
| **Modular monolith for `apps/api`** | Simpler local setup, ACID transactions across enrollment/attempt/grade tables, faster iteration. | Requires disciplined module boundaries inside `src/modules/` to prevent tight coupling. |
| **PostgreSQL + `pgvector` (instead of a separate vector DB)** | Single database to back up, transactional consistency with course deletions, native SQL ACL filtering. | Lower raw throughput at massive vector scale (acceptable for LMS workloads; HNSW/IVFFlat indexes cover growth). |
| **Redis + BullMQ for async work** | Keeps API request latency predictable for CSV imports, analytics refreshes, and embedding jobs. | Requires idempotent job handlers, retry policies, and dead-letter monitoring. |
| **Mock-first AI provider (`AI_PROVIDER=mock`)** | Zero-cost, deterministic CI/tests and full offline development without leaking API keys. | Mock output is structural/deterministic rather than generative; real provider parity verified behind a narrow adapter interface. |
| **Append-only grade & audit history** | Supports dispute resolution, rubric moderation, and tamper detection. | Slightly higher storage and read complexity (solved with current-state projection columns/views). |
