# ==============================================================================
# EduSphere Python Analytics, Grading & Retrieval Service (non-root)
# Build from services/python-analytics:
#   docker build -t edusphere-analytics services/python-analytics
# ==============================================================================

FROM python:3.12-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PORT=8000

WORKDIR /app

COPY requirements.txt ./
RUN python -m pip install --upgrade pip \
  && pip install --no-cache-dir -r requirements.txt

# Create dedicated non-root user
RUN groupadd --system --gid 1001 appgroup \
  && useradd --system --uid 1001 --gid appgroup --create-home appuser

COPY --chown=appuser:appgroup app ./app
COPY --chown=appuser:appgroup data ./data

USER appuser
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request; r = urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=3); exit(0 if r.status == 200 else 1)"

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
