# EduSphere — Deployment, Observability & Backup Runbook

This guide covers target deployment topology, secret management, SLI/SLO targets, alerting rules, backup/restore drills, and rollback procedures.

---

## 1. Target Deployment Topology

- **Web Portal (`apps/web`):** Next.js 15 standalone container (`:3000`) behind an HTTPS reverse proxy / TLS terminator.
- **Core API (`apps/api`):** Stateless Express REST + MCP + AI orchestration service (`:4000`), horizontally scalable.
- **Python Service (`services/python-analytics`):** FastAPI grading, CSV, analytics, and grounded retrieval service (`:8000`).
- **Worker (`edusphere-worker`):** Background job processor on `backend_net`.
- **State Tier (`backend_net` only):** PostgreSQL 16 + `pgvector` (system of record) and Redis 7 (queues/caching/rate-limit backing).

---

## 2. Environment & Secret Management Checklist

- Never commit `.env`, private keys, or real student PII.
- Store `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `DATABASE_URL`, `WEBHOOK_SECRET`, `MEDIA_SIGNING_SECRET`, and optional `LLM_API_KEY` in the platform secret manager (AWS Secrets Manager / GCP Secret Manager / GitHub Actions Environments).
- Rotate JWT signing secrets and webhook HMAC secrets quarterly (with overlapping verification window where needed).

---

## 3. SLI / SLO Targets

| Service / Metric | SLI | Target SLO |
| :--- | :--- | :--- |
| **Core API Availability** | `% of /health & /api/v1/* non-5xx responses` | `99.9%` monthly |
| **API Latency (p95)** | `edusphere_http_request_duration_ms_p95` | `< 250 ms` |
| **AI Fallback Rate** | `edusphere_ai_fallbacks_total / edusphere_ai_requests_total` | `< 2%` |
| **Backup RPO / RTO** | Daily `pg_dump` + restore drill | `RPO <= 24h`, `RTO <= 30m` |

---

## 4. Alerting Rules

| Alert | Trigger Condition | Action |
| :--- | :--- | :--- |
| **5xx Error Spike** | `5xx` rate `> 1%` over 5 minutes | Inspect logs by `X-Request-Id`; roll back latest deploy if regression confirmed. |
| **Readiness Degraded / Down** | `/ready` non-200 or `database != configured` in prod | Check PostgreSQL/Redis connectivity and network policies. |
| **AI Fallback / 429 Spike** | `edusphere_ai_fallbacks_total` or `429` spikes | Verify upstream provider quota/latency; set `AI_ENABLED=false` to degrade cleanly if needed. |
| **Backup Job Failure** | `backup-db.sh` exits non-zero | Check disk space, DB credentials, and re-run manual backup immediately. |

---

## 5. Observability Endpoints (`apps/api`)

- `GET /health` — liveness probe (`200 ok`).
- `GET /ready` — dependency & AI status probe (`status: ready` or `degraded` when `AI_ENABLED=false`).
- `GET /metrics` & `GET /api/v1/metrics` — JSON summary (`http` counters/avg/p95/buckets, `ai` counters/tokens) or Prometheus text (`?format=prometheus` or `Accept: text/plain`).

---

## 6. Backup, Restore & Rollback Procedures

### Backup (`infra/scripts/backup-db.sh`)
```bash
DATABASE_URL="postgresql://..." ./infra/scripts/backup-db.sh
```
Produces `infra/backups/edusphere-<timestamp>.dump` and `.sha256` checksum.

### Restore Drill (`infra/scripts/restore-db.sh`)
```bash
DATABASE_URL="postgresql://..." ./infra/scripts/restore-db.sh infra/backups/edusphere-<timestamp>.dump --confirm-restore
```
Verifies SHA-256 checksum before calling `pg_restore` and requires `--confirm-restore`.

### Smoke Check (`infra/scripts/smoke-check.sh`)
```bash
API_URL=http://localhost:4000 PYTHON_URL=http://localhost:8000 ./infra/scripts/smoke-check.sh
```

### Rollback Procedures
1. **Application rollback:** Redeploy previous container tag (`edusphere-api:<prev>`, `edusphere-web:<prev>`).
2. **Database migrations:** Only additive/expand-and-contract migrations are permitted so previous app versions stay compatible.
3. **Prompt rollback:** Set `AI_PROMPT_VERSION=1.0.0` (see `docs/governance.md`) and restart `api`.
