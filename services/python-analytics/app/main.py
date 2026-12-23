"""FastAPI entrypoint for the EduSphere grading, CSV, analytics, and AI retrieval service."""

from __future__ import annotations

from datetime import datetime, timezone
import os
from typing import Dict

from fastapi import Depends, FastAPI, HTTPException
from pydantic import BaseModel

from app.ai_pipeline import (
    PipelineIngestRequest,
    PipelineIngestResult,
    run_ingestion_pipeline,
)
from app.analytics import (
    CohortAnalyticsRequest,
    CohortAnalyticsResponse,
    LearnerRecordInput,
    LearnerRiskSummary,
    compute_cohort_analytics,
    compute_learner_summary,
)
from app.csv_import import CsvImportReport, CsvImportRequest, import_csv
from app.grading import (
    CertificatePrepareRequest,
    CertificatePrepareResult,
    McqGradingRequest,
    McqGradingResult,
    RubricGradingRequest,
    RubricGradingResult,
    aggregate_rubric,
    grade_mcq,
    prepare_certificate_payload,
)
from app.retrieval_service import (
    DeterministicMockLlmClient,
    InMemoryVectorRetriever,
    RateLimitExceededError,
    RetrievalOrchestrator,
    RetrieveAndAnswerRequest,
    RetrieveAndAnswerResponse,
    ServiceMetrics,
    SlidingWindowRateLimiter,
)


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


# Default DI singletons (overridable in tests via app.dependency_overrides)
_metrics = ServiceMetrics()
_retriever = InMemoryVectorRetriever()
_llm_client = DeterministicMockLlmClient(model=os.getenv("AI_MODEL", "edusphere-mock-v1"))
_rate_limiter = SlidingWindowRateLimiter(
    max_requests=int(os.getenv("AI_RATE_LIMIT_MAX", "30")),
    window_seconds=float(os.getenv("AI_RATE_LIMIT_WINDOW_SEC", "60")),
)
_orchestrator = RetrievalOrchestrator(
    retriever=_retriever,
    llm_client=_llm_client,
    metrics=_metrics,
    rate_limiter=_rate_limiter,
)


def get_metrics() -> ServiceMetrics:
    return _metrics


def get_orchestrator() -> RetrievalOrchestrator:
    return _orchestrator


app = FastAPI(
    title="EduSphere Grading, Analytics & AI Retrieval Service",
    version="0.3.0",
    description=(
        "Internal stateless service for deterministic grading, safe CSV imports, "
        "cohort analytics, at-risk rules, AI knowledge ingestion, and grounded retrieval."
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
    """Readiness probe; dependency checks expand when DB/vector wiring is enabled."""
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


@app.post("/api/v1/grading/mcq", response_model=McqGradingResult, tags=["grading"])
def grading_mcq(payload: McqGradingRequest) -> McqGradingResult:
    """Deterministically score MCQ responses against an authoritative answer key."""
    try:
        return grade_mcq(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/v1/grading/rubric", response_model=RubricGradingResult, tags=["grading"])
def grading_rubric(payload: RubricGradingRequest) -> RubricGradingResult:
    """Aggregate weighted rubric scores with strict [0, max_points] bounds."""
    try:
        return aggregate_rubric(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/v1/imports/csv", response_model=CsvImportReport, tags=["imports"])
def imports_csv(payload: CsvImportRequest) -> CsvImportReport:
    """Safely parse learner roster or question bank CSV payloads."""
    try:
        return import_csv(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post(
    "/api/v1/certificates/prepare",
    response_model=CertificatePrepareResult,
    tags=["certificates"],
)
def certificates_prepare(payload: CertificatePrepareRequest) -> CertificatePrepareResult:
    """Generate canonical certificate payload and SHA-256 verification checksum."""
    return prepare_certificate_payload(payload)


@app.post(
    "/api/v1/pipeline/ingest",
    response_model=PipelineIngestResult,
    tags=["ai-pipeline"],
)
def pipeline_ingest(payload: PipelineIngestRequest) -> PipelineIngestResult:
    """Run idempotent normalization, deduplication, chunking, and 384-dim embedding pipeline."""
    return run_ingestion_pipeline(payload)


@app.post(
    "/api/v1/analytics/cohort",
    response_model=CohortAnalyticsResponse,
    tags=["analytics"],
)
def analytics_cohort(payload: CohortAnalyticsRequest) -> CohortAnalyticsResponse:
    """Compute course completion, cohort stats, and transparent at-risk flags."""
    try:
        return compute_cohort_analytics(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post(
    "/api/v1/analytics/learner",
    response_model=LearnerRiskSummary,
    tags=["analytics"],
)
def analytics_learner(payload: LearnerRecordInput) -> LearnerRiskSummary:
    """Compute individual learner progress and transparent risk explanation."""
    return compute_learner_summary(payload)


@app.post(
    "/api/v1/ai/retrieve-and-answer",
    response_model=RetrieveAndAnswerResponse,
    tags=["ai-retrieval"],
)
async def ai_retrieve_and_answer(
    payload: RetrieveAndAnswerRequest,
    orchestrator: RetrievalOrchestrator = Depends(get_orchestrator),
) -> RetrieveAndAnswerResponse:
    """Tenant/role-filtered grounded Q&A with evidence metadata, confidence, and fallback."""
    try:
        return await orchestrator.answer(payload)
    except RateLimitExceededError as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc


@app.get("/api/v1/metrics", tags=["ops"])
def service_metrics(
    metrics: ServiceMetrics = Depends(get_metrics),
) -> Dict[str, object]:
    """Return structured operational counters without leaking raw prompt content."""
    return metrics.snapshot()
