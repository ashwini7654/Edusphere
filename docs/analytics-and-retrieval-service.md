# EduSphere — FastAPI Learning Analytics & Retrieval Service

This guide covers the transparent cohort/learner analytics module (`app/analytics.py`) and the grounded model & retrieval service (`app/retrieval_service.py`) in `services/python-analytics/`.

---

## 1. Endpoints

| Method & Path | Purpose | Error Codes |
| :--- | :--- | :--- |
| `POST /api/v1/analytics/cohort` | Course completion rate, mean/median/min/max score, pass rate, and at-risk learner list | `400` / `422` empty or invalid cohort |
| `POST /api/v1/analytics/learner` | Individual learner progress & risk explanation | `422` invalid input |
| `POST /api/v1/ai/retrieve-and-answer` | Tenant/role-filtered grounded Q&A with evidence metadata, confidence, disclaimer, and safe fallback | `429` rate limit exceeded, `422` invalid input |
| `GET /api/v1/metrics` | Request counts, fallback counts, rate-limit counts, avg latency, estimated tokens (**zero raw prompt text**) | `200` |

All previous endpoints (`/health`, `/ready`, `/grading/*`, `/imports/csv`, `/certificates/prepare`, `/pipeline/ingest`) remain unchanged.

---

## 2. Transparent At-Risk Rule Thresholds (`RISK_THRESHOLDS`)

| Signal | Threshold | Risk Points |
| :--- | :--- | :---: |
| Critical low progress | `< 20%` (not completed) | `+3` |
| Low progress | `< 40%` (not completed) | `+2` |
| Critical inactivity | `>= 14 days` (not completed) | `+3` |
| Warning inactivity | `>= 7 days` (not completed) | `+1` |
| Low average score | `< 65%` | `+2` |
| Below passing threshold | `< passing_score_percent` | `+1` |
| Critical overdue assignments | `>= 2` | `+2` |
| Warning overdue assignments | `>= 1` | `+1` |

Classification: `risk_score >= 4` → **`high`**, `>= 2` → **`medium`**, otherwise **`low`**.

---

## 3. Retriever, Model Abstraction & Resilience

- **Dependency Injection:** `get_orchestrator()` and `get_metrics()` injected via FastAPI `Depends` (cleanly overridable in tests via `app.dependency_overrides`).
- **Retriever (`BaseRetriever` / `InMemoryVectorRetriever`):** Reuses the deterministic 384-dim embedder from `app/ai_pipeline.py` and strictly filters `tenant_id`, `allowed_roles`, `deleted=False`, and unexpired `expires_at` **before** ranking cosine similarity.
- **Model Client (`BaseLlmClient` / `DeterministicMockLlmClient`):** Zero-key mock default configured by env (`AI_ENABLED`, `AI_PROVIDER`, `AI_MODEL`).
- **Concurrency & Fallbacks:** Bounded by `asyncio.Semaphore`, `asyncio.wait_for` timeout guard, bounded retries with backoff, and per-caller `SlidingWindowRateLimiter` (`429`). When AI is disabled or fails, the service degrades gracefully (`degraded: true`, `provider: "fallback"`) returning verified source references only.
- **Honesty & Grounding:** Every response carries `evidence[]`, `confidence`, and an explicit `disclaimer` clarifying that output is AI-assisted rather than authoritative system state.

---

## 4. Sample Data & Test Commands

Synthetic fixture: [sample_cohort.json](../services/python-analytics/data/sample_cohort.json) (5 demo learners across low, medium, and high risk).

```bash
cd services/python-analytics
.venv\Scripts\python.exe -m pytest -v
.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```
