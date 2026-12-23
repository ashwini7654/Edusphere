# EduSphere — Python Grading Utilities & AI Knowledge Pipeline

The FastAPI service under `services/python-analytics/` handles stateless deterministic MCQ grading, weighted rubric score aggregation, safe CSV imports, canonical certificate payload preparation, and the reproducible AI data/knowledge ingestion pipeline.

---

## 1. Endpoints

| Method & Path | Purpose | Error Codes |
| :--- | :--- | :--- |
| `GET /health` | Liveness probe | `200` |
| `GET /ready` | Readiness probe (`ai_provider`, dependency status) | `200` |
| `POST /api/v1/grading/mcq` | Deterministic MCQ scoring with per-question breakdown | `400` unknown ID, `422` duplicate/invalid key |
| `POST /api/v1/grading/rubric` | Weighted rubric aggregation with `[0, max_points]` bounds | `400` / `422` out-of-range or duplicate criterion |
| `POST /api/v1/imports/csv` | Safe parser for `roster` and `questions` CSV imports with row errors | `400` empty or missing columns |
| `POST /api/v1/certificates/prepare` | Canonical certificate JSON + SHA-256 verification checksum | `422` invalid payload |
| `POST /api/v1/pipeline/ingest` | Normalization, dedup, chunking, and 384-dim local embeddings | `422` invalid schema; partial failures returned in `failures[]` |

---

## 2. Sample Fixtures & Data Provenance

All sample files live in `services/python-analytics/data/` and contain **100% synthetic data** (no real PII or credentials):

- `sample_roster.csv` — 3 synthetic learner enrollment rows.
- `sample_questions.csv` — 3 synthetic MCQ items.
- `sample_mcq_request.json` — sample grading request payload.
- `sample_knowledge_v1.json` — versioned (`v1.0.0`) synthetic lesson & policy corpus with `access_scope` and `allowed_roles`.

---

## 3. Pipeline Transformation Steps (`app/ai_pipeline.py`)

1. **Pydantic validation** — validates `document_id`, `tenant_id`, `source_type`, `access_scope`, `allowed_roles`, and `version`.
2. **Duplicate event dedup** — ignores repeated `document_id` events inside the same batch (`skipped_duplicate_count`).
3. **Resilience / throttling** — records transient failures with `retryable: true` after bounded retries (`max_retries`).
4. **Normalization** — `NFKC` Unicode normalization, control-character stripping, whitespace collapsing; blank content is rejected as non-retryable failure.
5. **Idempotent hash check** — SHA-256 `content_hash` skips unchanged documents when `known_hashes` is supplied (`skipped_unchanged_count`).
6. **Overlapping chunking** — word windows (`chunk_words=80`, `overlap_words=15`) with provenance metadata (`start_word`, `end_word`, `content_hash`, `access_scope`).
7. **Deterministic embedding** — 384-dim L2-normalized signed token-hash TF vector (`edusphere-hash-384`, `v1`), matching `apps/api/src/modules/retrieval/embedder.ts`.

---

## 4. Benchmark & Limitations

- **Benchmark:** `test_mcq_grading_batch_benchmark_1000_items` grades 1,000 MCQ items end-to-end through FastAPI `TestClient` in **~0.01s (~10 ms)** on Python 3.13.1 (CI threshold `< 2000 ms`).
- Embeddings use a deterministic local hash-TF vector suitable for reproducible CI/testing rather than semantic dense embeddings from a hosted LLM.
- CSV imports return structured validated records in memory; durable persistence happens via `apps/api` into PostgreSQL.
- `sanitize_csv_cell()` neutralizes leading formula characters (`=`, `+`, `-`, `@`, `\t`, `\r`) for spreadsheet export safety.

---

## 5. Setup & Test Commands

```bash
cd services/python-analytics

# Create venv & install dependencies
python -m venv .venv
# Windows PowerShell: .venv\Scripts\python.exe -m pip install -r requirements.txt
# macOS/Linux:        source .venv/bin/activate && pip install -r requirements.txt

# Run API locally (http://localhost:8000)
.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000

# Run pytest suite (includes 1,000-item MCQ batch grading benchmark)
.venv\Scripts\python.exe -m pytest -v
```
