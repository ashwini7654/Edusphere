# EduSphere Python Analytics Service

FastAPI microservice providing grading helpers, CSV validation/export pipelines, cohort analytics, and ACL-scoped AI/RAG retrieval (defaulting to `AI_PROVIDER=mock`).

## Local Run

```bash
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS/Linux:        source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

## Tests

```bash
pytest
```
