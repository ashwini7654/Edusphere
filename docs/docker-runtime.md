# EduSphere — Docker Runtime & Containerized AI Configuration

EduSphere ships multi-stage, non-root Dockerfiles and a reproducible Docker Compose stack (`infra/docker-compose.yml`) covering the web UI, REST/MCP/AI API, Python grading/analytics/RAG service, PostgreSQL (`pgvector`), Redis, and background worker placeholder.

---

## 1. Service Topology & Network Isolation

```mermaid
flowchart LR
    Browser["Browser / User"]
    Web["web (Next.js :3000)\nfrontend_net"]
    API["api (Express :4000)\nfrontend_net + backend_net"]
    Analytics["analytics (FastAPI :8000)\nbackend_net"]
    Worker["worker (Standby)\nbackend_net"]
    PG[("postgres (pgvector:pg16)\nbackend_net only")]
    Redis[("redis (7-alpine)\nbackend_net only")]

    Browser --> Web
    Web --> API
    API --> PG
    API --> Redis
    API --> Analytics
    Analytics --> PG
    Worker --> PG
    Worker --> Redis
```

- `frontend_net` isolates browser-facing containers (`web` and `api`).
- `backend_net` protects `postgres`, `redis`, `analytics`, and `worker` from direct access by `web`.
- Database and Redis ports bind to `127.0.0.1` on the host only.

---

## 2. Container Hardening & Healthchecks

| Service | Base Image | Non-Root User | Resource Limit | Healthcheck |
| :--- | :--- | :--- | :--- | :--- |
| `api` | `node:22-alpine` (multi-stage) | `node` | `1.0 CPU / 512M` | `GET /health` |
| `web` | `node:22-alpine` (multi-stage, `standalone`) | `nextjs` (`1001`) | `1.0 CPU / 512M` | `GET /` |
| `analytics` | `python:3.12-slim` | `appuser` (`1001`) | `1.0 CPU / 512M` | `GET /health` |
| `worker` | `edusphere-api` image | `node` | `0.5 CPU / 256M` | Standby liveness probe |
| `postgres` | `pgvector/pgvector:pg16` | image default | `1.0 CPU / 1G` | `pg_isready` |
| `redis` | `redis:7-alpine` | image default | `0.5 CPU / 256M` | `redis-cli ping` |

`.dockerignore` excludes `node_modules`, `.venv`, `.env`, `.git`, build outputs, and caches so secrets and bulky local artifacts are never copied into images.

---

## 3. Running Locally

```bash
# 1. Create local env file from safe template
cp infra/.env.example .env

# 2. Replace placeholder values in .env, then validate Compose syntax
docker compose -f infra/docker-compose.yml --env-file .env config

# 3. Build & start the full stack
docker compose -f infra/docker-compose.yml --env-file .env up --build

# 4. Run database migrations once postgres is healthy
npm run db:migrate --workspace=@edusphere/api
```

---

## 4. Externalized AI Runtime & Safe Degradation

All AI/retrieval controls are configured strictly via environment variables (zero baked-in keys or model weights):

- `AI_ENABLED=true` (set `false` to disable AI safely)
- `AI_PROVIDER=mock` (deterministic zero-key default)
- `AI_MODEL=edusphere-mock-v1`
- `AI_TIMEOUT_MS=5000`
- `AI_MAX_RETRIES=2`
- `VECTOR_STORE=pgvector`

To verify graceful degradation with AI disabled:

```bash
AI_ENABLED=false docker compose -f infra/docker-compose.yml --env-file .env up
```

Core LMS flows (login, catalog, enrollment, lesson progression, assessments, grading, certificates) continue running normally while AI endpoints return safe `503 AI_DISABLED` / fallback responses.
