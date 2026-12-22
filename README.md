# EduSphere (Orion LMS)

**EduSphere** is a modular Learning Management, Course Authoring, and Assessment Platform designed around strict role boundaries, tamper-resistant assessment workflows, deterministic analytics, and retrieval-augmented study assistance.

> **Disclaimer:** This repository uses **synthetic seed data** and **sandbox integrations** (including `AI_PROVIDER=mock` by default and local/mocked external services) strictly for development, testing, and demonstration purposes. Do not enter real student PII or production credentials.

---

## Roles & Capabilities

| Role | Primary Responsibilities |
| :--- | :--- |
| **Learner** | Browse published courses, enroll, progress through unlocked lessons, take timed/limited-attempt assessments, view grades/feedback, and download issued certificates. |
| **Instructor** | Manage cohorts, monitor learner progress and at-risk analytics, review submissions, and facilitate course delivery. |
| **Course Author** | Draft, version, and organize courses, modules, lessons, prerequisites, resource attachments, and question banks before publishing. |
| **Assessor** | Perform rubric-based grading for manual/essay items, moderate scores, leave structured feedback, and finalize assessment grades. |
| **Administrator** | Manage users, roles, system policies, audit logs, certificate revocation, background job health, and platform configuration. |

---

## Architecture Summary

EduSphere is structured as a polyglot monorepo with clear service boundaries:

- **`apps/web`** — **Next.js (App Router) + TypeScript + Tailwind CSS** (`:3000`)
  Responsive frontend for learners, instructors, authors, assessors, and administrators. Communicates with the REST API only; holds no business authority over unlocking, grading, or certification.
- **`apps/api`** — **Node.js + Express + TypeScript** (`:4000`)
  **System of record** and policy enforcement boundary. Owns authentication, RBAC, course authoring/versioning, enrollments, lesson progression rules, assessment attempts, grade finalization, certificate issuance, and audit logging.
- **`services/python-analytics`** — **Python 3 + FastAPI + Pydantic + pytest** (`:8000`)
  Stateless compute and intelligence service responsible for automated/statistical grading helpers, CSV/bulk export & import validation, cohort/item analytics, and AI/RAG retrieval over course content (`AI_PROVIDER=mock` by default).
- **Data & Async Infrastructure** (`infra/`)
  - **PostgreSQL + `pgvector`**: Primary relational store plus vector embeddings for course material retrieval.
  - **Redis + BullMQ**: Job queues (analytics refreshes, CSV processing, indexing, notifications), rate limiting, and short-lived caching.

See [docs/architecture.md](docs/architecture.md) for service boundaries, the entity ownership matrix, and core architectural trade-offs, and [docs/rubric-tracker.md](docs/rubric-tracker.md) for the delivery checklist and security invariants.

---

## Repository Layout

```text
.
├── apps/
│   ├── web/                    # Next.js App Router + TypeScript + Tailwind CSS
│   └── api/                    # Express + TypeScript modular REST API (system of record)
├── services/
│   └── python-analytics/       # FastAPI + Pydantic + pytest analytics & AI retrieval service
├── infra/
│   ├── docker-compose.yml      # Local infrastructure scaffold (PostgreSQL + pgvector, Redis)
│   └── .env.example            # Infrastructure environment template
├── docs/
│   ├── architecture.md         # Service boundaries, ownership matrix & trade-offs
│   └── rubric-tracker.md       # 15-area rubric tracker & security invariants
├── .env.example                # Root environment template (mirrors infra/.env.example)
├── .gitignore
├── package.json                # npm workspaces & root scripts
└── README.md
```

---

## Prerequisites

- **Node.js** `>= 20.x` and **npm** `>= 10.x`
- **Python** `>= 3.11` with `venv` and `pip`
- **Docker** & **Docker Compose** (for PostgreSQL with `pgvector` and Redis)
- **Git**

---

## Local Setup

1. **Configure environment variables**

   ```bash
   cp .env.example .env
   ```

   Update placeholder values in `.env` as needed. By default, `AI_PROVIDER=mock` and `EMBEDDING_PROVIDER=mock` so no external API keys are required.

2. **Start infrastructure services (PostgreSQL + pgvector, Redis)**

   ```bash
   docker compose -f infra/docker-compose.yml --env-file .env up -d postgres redis
   ```

3. **Install JavaScript workspace dependencies**

   ```bash
   npm install
   ```

4. **Set up the Python analytics service**

   ```bash
   cd services/python-analytics
   python -m venv .venv
   # Windows PowerShell: .venv\Scripts\Activate.ps1
   # macOS/Linux:        source .venv/bin/activate
   pip install -r requirements.txt
   cd ../..
   ```

5. **Run services (once application dependencies are installed)**

   - Web UI (`:3000`): `npm run dev:web`
   - REST API (`:4000`): `npm run dev:api`
   - Python Analytics (`:8000`):
     ```bash
     cd services/python-analytics
     uvicorn app.main:app --reload --port 8000
     ```

6. **Verification & Quality Scripts**

   ```bash
   npm run build:api
   npm run typecheck
   npm run lint
   npm run test
   ```

   Python tests:

   ```bash
   cd services/python-analytics
   pytest
   ```

---

## Health & Readiness Endpoints

Each backend service exposes baseline operational probes:

- **Express API (`:4000`)**: `GET /health`, `GET /ready`
- **Python Analytics (`:8000`)**: `GET /health`, `GET /ready`
