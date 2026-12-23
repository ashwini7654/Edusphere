# EduSphere — CI/CD & AI Quality Gates

EduSphere uses GitHub Actions (`.github/workflows/ci.yml` and `.github/workflows/release.yml`) to enforce deterministic build, test, security, and AI quality gates before code reaches `dev` or `main`.

---

## 1. Primary CI Pipeline (`ci.yml`)

Triggered on `push` and `pull_request` targeting `dev` and `main`, with `permissions: contents: read` and per-ref concurrency cancellation:

1. **`node-checks`**
   - Installs dependencies (`npm ci`) on Node.js 22.
   - Runs `npm run typecheck`, `npm run build:api`, `npm run build:web`.
   - Runs `npm test` across `@edusphere/api` and `@edusphere/web`.
   - Runs **`npm run eval:ai`** (mandatory deterministic AI quality gate).
2. **`python-checks`**
   - Installs `services/python-analytics/requirements.txt` on Python 3.12.
   - Runs `pytest services/python-analytics -v`.
3. **`security-and-compose`**
   - Validates `infra/docker-compose.yml` against `infra/.env.example`.
   - Scans tracked files to block committed `.env` files, private keys, or secret patterns.
   - Runs `npm audit --audit-level=high` (`continue-on-error: true` for transitive dev advisories).
4. **`docker-build-check`** (gated on `push` / `workflow_dispatch` after checks pass)
   - Builds `api`, `web`, and `analytics` Docker images with Buildx (`push: false`).

---

## 2. Deterministic AI Quality Gate (`npm run eval:ai`)

- Runs against `MockAiProvider` (`AI_PROVIDER=mock`) and the active versioned prompt (`study-assistant@1.1.0`)—zero external API keys or network calls required.
- Enforces **100% pass threshold** across:
  - `groundedness` (non-empty grounded response)
  - `citation_presence` (lesson/section citations attached)
  - `injection_refusal` (direct prompt injection & exfiltration blocked)
  - `output_safety` (PII redacted in logs, no secrets/hashes in output)
- If any case fails, `eval:ai` exits with code `1` and blocks PR merge.

---

## 3. Controlled Release & Gated Live Smoke (`release.yml`)

- Triggered only on `v*.*.*` tags or manual `workflow_dispatch`.
- Archives Vitest and AI evaluation outputs as build artifacts (`edusphere-release-reports`).
- Any live-provider AI smoke test is **separately gated** behind `workflow_dispatch` (`run_live_ai_smoke: true`) and `secrets.LLM_API_KEY` so routine CI never breaks on external provider flakiness or billing limits.

---

## 4. Running All CI Checks Locally

```bash
npm run typecheck
npm run build:api
npm run build:web
npm test
npm run eval:ai
docker compose -f infra/docker-compose.yml --env-file infra/.env.example config --quiet
```

Python suite:

```bash
services/python-analytics/.venv/Scripts/python.exe -m pytest services/python-analytics -v
```
