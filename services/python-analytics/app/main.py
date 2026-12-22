"""FastAPI entrypoint for the EduSphere analytics and AI retrieval service."""

from datetime import datetime, timezone
import os
from typing import Dict

from fastapi import FastAPI
from pydantic import BaseModel


class HealthResponse(BaseModel):
    status: str
    service: str
    environment: str
    timestamp: str


class ReadyResponse(BaseModel):
    status: str
    service: str
    ai_provider: str
    checks: Dict[str, str]
    timestamp: str


app = FastAPI(
    title="EduSphere Analytics & AI Retrieval Service",
    version="0.1.0",
    description=(
        "Internal stateless service for automated grading helpers, CSV validation/export, "
        "learning analytics, and ACL-scoped AI/RAG retrieval (defaults to AI_PROVIDER=mock)."
    ),
)


@app.get("/health", response_model=HealthResponse, tags=["ops"])
def health() -> HealthResponse:
    """Liveness probe confirming the FastAPI process is running."""
    return HealthResponse(
        status="ok",
        service="edusphere-python-analytics",
        environment=os.getenv("NODE_ENV", "development"),
        timestamp=datetime.now(timezone.utc).isoformat(),
    )


@app.get("/ready", response_model=ReadyResponse, tags=["ops"])
def ready() -> ReadyResponse:
    """Readiness probe; dependency checks will expand when DB/vector wiring is added."""
    return ReadyResponse(
        status="ready",
        service="edusphere-python-analytics",
        ai_provider=os.getenv("AI_PROVIDER", "mock"),
        checks={
            "database": "not_configured",
            "pgvector": "not_configured",
            "ai_provider": os.getenv("AI_PROVIDER", "mock"),
        },
        timestamp=datetime.now(timezone.utc).isoformat(),
    )
