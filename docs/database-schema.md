# EduSphere (Orion LMS) — Database Schema & `pgvector` Retrieval

This document describes the PostgreSQL + `pgvector` relational schema, concurrency and transaction guarantees, AI-ready document/embedding retrieval design, and migration workflow in `apps/api/`.

> **Runtime Note:** When `DATABASE_URL` is unset (e.g., quick local demos or unit tests), `apps/api` continues to use the seeded in-memory store and `InMemoryRetrievalStore`. Set `DATABASE_URL` to run migrations and query PostgreSQL + `pgvector`.

---

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    TENANTS ||--o{ USERS : isolates
    TENANTS ||--o{ COURSES : owns
    TENANTS ||--o{ AI_DOCUMENTS : scopes

    USERS ||--o{ REFRESH_TOKENS : holds
    USERS ||--o{ ENROLLMENTS : enrolls
    USERS ||--o{ ASSESSMENT_ATTEMPTS : takes
    USERS ||--o{ ASSIGNMENT_SUBMISSIONS : submits
    USERS ||--o{ CERTIFICATES : earns
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--o{ AUDIT_EVENTS : triggers

    COURSES ||--o{ TOPICS : contains
    TOPICS ||--o{ LESSONS : orders
    LESSONS ||--o{ LESSON_PREREQUISITES : requires
    COURSES ||--o{ ENROLLMENTS : accepts
    ENROLLMENTS ||--o{ LESSON_PROGRESS : tracks

    COURSES ||--o{ ASSESSMENTS : defines
    ASSESSMENTS ||--o{ ASSESSMENT_VERSIONS : snapshots
    ASSESSMENTS ||--o{ ASSESSMENT_QUESTIONS : contains
    ASSESSMENTS ||--o{ ASSESSMENT_ATTEMPTS : records

    COURSES ||--o{ ASSIGNMENTS : defines
    ASSIGNMENTS ||--o{ ASSIGNMENT_SUBMISSIONS : collects
    ASSIGNMENT_SUBMISSIONS ||--o{ RUBRIC_SCORES : graded_with

    AI_DOCUMENTS ||--o{ AI_DOCUMENT_CHUNKS : splits_into
```

---

## 2. Concurrency & Transaction Boundaries

Every state-changing operation that enforces a security or integrity invariant executes inside an explicit PostgreSQL transaction:

| Operation | Database Guard | Transaction / Locking Strategy |
| :--- | :--- | :--- |
| **Enrollment creation** | `UNIQUE (tenant_id, user_id, course_id)` | `INSERT ... ON CONFLICT DO NOTHING` or catch `23505` → return `409 ALREADY_ENROLLED`. |
| **Lesson prerequisite completion** | `UNIQUE (enrollment_id, lesson_id)` + `chk_no_self_prerequisite` | Verify all `lesson_prerequisites` exist in `lesson_progress` inside the same transaction; DFS cycle check before inserting new prerequisite edges. |
| **Assessment attempt reservation** | `UNIQUE (assessment_id, user_id, attempt_number)` | Lock the user's `enrollments` or `assessments` row (`SELECT ... FOR UPDATE`), count existing attempts, verify `< max_attempts`, then insert `attempt_number = count + 1`. Prevents concurrent race conditions from exceeding `max_attempts`. |
| **Assessment submission & grading** | `status IN ('in_progress', 'submitted')` | `UPDATE ... WHERE id = $1 AND status = 'in_progress' RETURNING *`; submitted attempts and scores are immutable and reference an immutable `assessment_versions` snapshot. |
| **Rubric grading** | `chk_rubric_points_bounded` (`0 <= points_awarded <= max_points`) | Upsert `rubric_scores`, compute `total_score` server-side, insert append-only `audit_events` row and learner notification atomically. |
| **Certificate issuance** | `UNIQUE (user_id, course_id)` + `UNIQUE (verification_code)` | Re-verify completed lesson count and passing finalized assessment attempts in-transaction before issuing; write audit event on issuance or revocation. |
| **Refresh token rotation** | `UNIQUE (token_hash)` + `revoked_at` + `replaced_by_jti` | Atomically mark old token revoked and insert successor inside one transaction. |

---

## 3. `pgvector` Ingestion, Chunking, ACL & Re-Indexing

Implemented in `apps/api/db/migrations/002_ai_embeddings_pgvector.sql` and `apps/api/src/modules/retrieval/`:

1. **Chunking (`chunker.ts`):** Overlapping word windows (default 80 words, 15-word overlap) preserve boundary context and store `{ startWord, endWord, title }` provenance in `metadata JSONB`.
2. **Embedding (`embedder.ts`):** Deterministic 384-dimensional L2-normalized signed token-hash TF vector (`edusphere-hash-384`, `v1`) ensures reproducible zero-key CI and matches `vector(384)`.
3. **Vector Index:** Uses `HNSW (embedding vector_cosine_ops)` for strong recall without requiring pre-populated training centroids (unlike `IVFFlat`, which is typically preferred once a table exceeds ~10k+ rows with `lists ≈ sqrt(rows)`).
4. **Mandatory Retrieval Filters (`retrieveAuthorizedChunks` / `retrieveAuthorizedChunksPg`):**
   - `d.tenant_id = $tenantId AND c.tenant_id = $tenantId` — strict cross-tenant isolation.
   - `d.deleted_at IS NULL` — soft-deleted or revoked sources never appear.
   - `d.retention_until IS NULL OR d.retention_until > NOW()` — retention-expired documents excluded.
   - `$role = ANY(d.allowed_roles)` + `access_scope` checks (`public`, `enrolled`, `author_only`, `admin_only`).
5. **Idempotent Re-Indexing:** `computeContentHash` (SHA-256 over normalized text) skips re-embedding when content is unchanged; when content changes, `version` increments and previous chunks are replaced atomically.

---

## 4. Migrations & Local Setup

Migrations live in `apps/api/db/migrations/`:

- `001_core_lms_schema.sql` — 19 core LMS tables, constraints, and indexes.
- `002_ai_embeddings_pgvector.sql` — `pgvector` extension, `ai_documents`, `ai_document_chunks`, GIN + HNSW indexes.
- `003_seed_synthetic.sql` — safe idempotent synthetic seed rows (no real PII or secrets).

### Run Locally with Docker Compose

```bash
# 1. Copy env template (replace placeholder DB credentials)
cp .env.example .env

# 2. Start PostgreSQL + pgvector and Redis
docker compose -f infra/docker-compose.yml --env-file .env up -d postgres redis

# 3. Apply SQL migrations transactionally (tracked in schema_migrations)
npm run db:migrate --workspace=@edusphere/api
```

### Run Automated Schema & Retrieval Tests (No Docker Needed)

```bash
npm run typecheck
npm run build:api
npm test --workspace=@edusphere/api
```
