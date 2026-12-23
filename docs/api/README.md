# EduSphere API Documentation & Contracts

This directory contains the machine-readable **OpenAPI 3.1.0** specification and **Postman** collection/environment for EduSphere.

---

## 1. Files

- [openapi.yaml](openapi.yaml) — OpenAPI 3.1.0 specification for Express `/api/v1` (`http://localhost:4000/api/v1`) and Python FastAPI reference (`http://localhost:8000`).
- [edusphere.postman_collection.json](edusphere.postman_collection.json) — Postman v2.1 collection grouped by API domain, with an automatic Login script that populates `{{accessToken}}`.
- [edusphere.local.postman_environment.json](edusphere.local.postman_environment.json) — Local sandbox environment variables (`baseUrl`, `pythonUrl`, `accessToken`, `courseId`, `idempotencyKey`).

### Importing into Postman / Swagger Viewer
1. Open Postman → **Import** → select both `edusphere.postman_collection.json` and `edusphere.local.postman_environment.json`.
2. Select **EduSphere Local Sandbox** in the top-right environment dropdown.
3. Run **Auth → Login** first; `{{accessToken}}` is populated automatically for all subsequent requests.
4. For OpenAPI rendering, load `docs/api/openapi.yaml` in Swagger Editor, Redocly, or VS Code OpenAPI Preview.

---

## 2. MCP Tool Contracts (`/api/v1/mcp`)

| Tool Name | Mode | Role Scope | Timeout | Approval Required |
| :--- | :--- | :--- | :---: | :---: |
| `edusphere_search_courses` | `read_only` | All 5 roles | `2000ms` | No |
| `edusphere_get_learner_progress` | `read_only` | `learner` (self), `instructor`, `assessor`, `admin` | `2000ms` | No |
| `edusphere_request_course_publish` | `write` | `course_author`, `instructor`, `admin` | `3000ms` | **Yes** (`pending_approval`) |

---

## 3. Python FastAPI Endpoints (`:8000`)

| Method & Path | Purpose |
| :--- | :--- |
| `GET /health`, `GET /ready` | Liveness and readiness probes |
| `POST /api/v1/grading/mcq` | Deterministic MCQ scoring with breakdown |
| `POST /api/v1/grading/rubric` | Weighted rubric score aggregation |
| `POST /api/v1/imports/csv` | Roster & question bank CSV import with row errors |
| `POST /api/v1/certificates/prepare` | Canonical certificate payload + SHA-256 checksum |
| `POST /api/v1/pipeline/ingest` | Idempotent normalization, dedup, chunking & 384-dim embeddings |
| `POST /api/v1/analytics/cohort` | Cohort completion rate, score stats, and at-risk learners |
| `POST /api/v1/analytics/learner` | Individual learner progress & risk explanation |
| `POST /api/v1/ai/retrieve-and-answer` | Tenant/role-filtered grounded Q&A with evidence & fallback |
| `GET /api/v1/metrics` | Latency, request, fallback & token-estimate counters |
