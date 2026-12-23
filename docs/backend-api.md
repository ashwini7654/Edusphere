# EduSphere (Orion LMS) — Backend API Guide (`apps/api`)

The Express + TypeScript modular REST API under `apps/api/` is the **single system of record** for EduSphere, versioned under `/api/v1`.

> **Sandbox Store Notice:** Current endpoints run against a clean in-memory repository store (`src/lib/store.ts`) seeded with synthetic data so the API and automated tests execute immediately without Docker. PostgreSQL + `pgvector` migrations replace this repository adapter next.

---

## 1. Response Envelopes & Correlation

Every request receives an `X-Request-Id` header (propagated from incoming header if valid, otherwise UUID-generated).

### Success Envelope
```json
{
  "data": { "...": "..." },
  "meta": {
    "requestId": "550e8400-e29b-41d4-a716-446655440000",
    "timestamp": "2026-12-23T09:00:00.000Z"
  }
}
```

### Error Envelope
```json
{
  "error": {
    "code": "PREREQUISITE_NOT_MET",
    "message": "Complete all prerequisite lessons before marking this lesson complete",
    "requestId": "550e8400-e29b-41d4-a716-446655440000"
  }
}
```

Stack traces, secrets, and raw SQL errors are never returned to clients.

---

## 2. Authentication & Account Flow (`/api/v1/auth`)

- Passwords hashed with Node `crypto.scryptSync` + per-user random salt and compared using `crypto.timingSafeEqual`.
- Access tokens (15m TTL) + rotating refresh tokens (7d TTL, `jti` revocation list) are returned in the JSON payload **and** set as `HttpOnly`, `SameSite=Lax` cookies (`edusphere_access_token`, `edusphere_refresh_token`).
- `POST /api/v1/auth/signup` always assigns the `learner` role; attempting to self-assign any elevated role returns `403 PRIVILEGE_ESCALATION_BLOCKED`.

| Method & Path | Auth | Purpose |
| :--- | :--- | :--- |
| `POST /api/v1/auth/signup` | Public | Register a new learner account (`201`) |
| `POST /api/v1/auth/login` | Public | Verify credentials and issue access + refresh tokens |
| `POST /api/v1/auth/refresh` | Refresh token | Rotate refresh token and issue new access token |
| `POST /api/v1/auth/logout` | Refresh token | Revoke refresh token and clear auth cookies |
| `GET /api/v1/auth/me` | Required | Fetch current user profile |
| `PATCH /api/v1/auth/me` | Required | Update display name, bio, timezone, notification prefs |

### Local-Only Seeded Demo Accounts (Synthetic)

| Role | Email | Password |
| :--- | :--- | :--- |
| `learner` | `learner@edusphere.local` | `EduLearner!2026` |
| `instructor` | `instructor@edusphere.local` | `EduInstructor!2026` |
| `course_author` | `author@edusphere.local` | `EduAuthor!2026` |
| `assessor` | `assessor@edusphere.local` | `EduAssessor!2026` |
| `admin` | `admin@edusphere.local` | `EduAdmin!2026` |

> Never use these credentials outside local sandbox development.

---

## 3. Core LMS Endpoints

### Operational Probes
- `GET /health` — liveness probe
- `GET /ready` — readiness probe (`database`, `redis`, `pythonAnalytics`, `aiEnabled`)

### Courses & Hierarchy (`/api/v1/courses`)
- `GET /api/v1/courses?q=&category=&difficulty=&page=1&limit=12` — list/search/filter/paginate (drafts hidden from non-authors)
- `GET /api/v1/courses/:courseId` — course details with topics, lessons, assessments (without answer keys), and assignments
- `POST /api/v1/courses` — create draft course (`course_author`, `instructor`, `admin`)
- `PATCH /api/v1/courses/:courseId` — update course metadata (`course_author`, `instructor`, `admin`)
- `PATCH /api/v1/courses/:courseId/status` — publish/unpublish (`course_author`, `instructor`, `admin`)
- `POST /api/v1/courses/:courseId/topics` — add topic
- `POST /api/v1/courses/:courseId/topics/:topicId/lessons` — add lesson with optional `prerequisiteLessonIds`

### Enrollments & Progress
- `GET /api/v1/enrollments` — learner's enrollments with computed `progressPercent`
- `POST /api/v1/enrollments` — enroll (`409 ALREADY_ENROLLED` on duplicate)
- `GET /api/v1/progress/:courseId` — completed lesson IDs & progress %
- `POST /api/v1/progress/complete` — mark lesson complete (`403 NOT_ENROLLED`, `409 PREREQUISITE_NOT_MET`)

### Assessments & Attempts (`/api/v1/assessments`)
- `GET /api/v1/assessments/:assessmentId` — safe assessment payload (**answer keys stripped**) + attempt history
- `POST /api/v1/assessments/:assessmentId/attempts` — start attempt (`409 ATTEMPT_LIMIT_REACHED`)
- `POST /api/v1/assessments/:assessmentId/attempts/:attemptId/submit` — deterministic server-side MCQ grading, immutable submitted history, posts grade notification

### Assignments & Grading (`/api/v1/assignments`)
- `GET /api/v1/assignments/:assignmentId` — rubric & learner's latest submission
- `POST /api/v1/assignments/:assignmentId/submissions` — Zod-validated submission
- `GET /api/v1/assignments/submissions/queue` — pending submissions queue (`assessor`, `instructor`, `admin`)
- `POST /api/v1/assignments/submissions/:submissionId/grade` — rubric score validation, feedback, and learner notification

### Certificates (`/api/v1/certificates`)
- `GET /api/v1/certificates` — learner's issued certificates
- `GET /api/v1/certificates/eligibility/:courseId` — server-verified eligibility report
- `POST /api/v1/certificates/issue` — issue certificate (`409 NOT_ELIGIBLE` if lessons or assessments incomplete)
- `GET /api/v1/certificates/verify/:code` — **public** certificate verification endpoint

### Notifications (`/api/v1/notifications`)
- `GET /api/v1/notifications?unreadOnly=false` — list user notifications with `meta.unreadCount`
- `PATCH /api/v1/notifications/:notificationId/read` — mark one read
- `POST /api/v1/notifications/read-all` — mark all read

---

## 4. LLM Orchestration Extension (`/api/v1/ai`)

- **Interface:** `AiProvider` (`src/modules/ai/provider.ts`) with deterministic `MockAiProvider` default (`AI_PROVIDER=mock`).
- **Config:** `AI_ENABLED`, `AI_PROVIDER`, `AI_MODEL`, `AI_TIMEOUT_MS`, `AI_MAX_RETRIES`.
- **Prompt Versioning:** `PROMPT_TEMPLATES` (`src/modules/ai/prompts.ts`) tags responses with `promptVersion`.
- **Resilience:** `AbortController` timeout guard, bounded retry/backoff, Zod input/output validation, metadata-only logging (never logs raw prompts or secrets).
- **Graceful Degradation:** When `AI_ENABLED=false`, `POST /api/v1/ai/assist` returns `503 AI_DISABLED` while all core LMS routes stay healthy.

| Method & Path | Purpose |
| :--- | :--- |
| `GET /api/v1/ai/status` | Reports enabled state, provider, model, timeout, retries |
| `POST /api/v1/ai/assist` | Validates prompt & returns grounded answer with citations |

---

## 5. Key Error Codes

`VALIDATION_ERROR` (`400`), `AUTH_REQUIRED` (`401`), `INVALID_CREDENTIALS` (`401`), `INVALID_TOKEN` (`401`), `REFRESH_TOKEN_REVOKED` (`401`), `PRIVILEGE_ESCALATION_BLOCKED` (`403`), `INSUFFICIENT_ROLE` (`403`), `NOT_ENROLLED` (`403`), `ALREADY_ENROLLED` (`409`), `PREREQUISITE_NOT_MET` (`409`), `ATTEMPT_LIMIT_REACHED` (`409`), `ATTEMPT_ALREADY_SUBMITTED` (`409`), `NOT_ELIGIBLE` (`409`), `AI_DISABLED` (`503`), `AI_PROVIDER_ERROR` (`503`).

---

## 6. Running & Testing

```bash
# Run API dev server (http://localhost:4000)
npm run dev:api

# Typecheck & build
npm run typecheck
npm run build:api

# Run Vitest + Supertest suite
npm test --workspace=@edusphere/api
```

To connect `apps/web` to the live API, set in `apps/web/.env.local`:

```env
NEXT_PUBLIC_USE_LIVE_API=true
NEXT_PUBLIC_API_URL=http://localhost:4000
```
