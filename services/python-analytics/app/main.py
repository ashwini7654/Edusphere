"""FastAPI entrypoint for the EduSphere grading, CSV, analytics, and AI pipeline service."""

from __future__ import annotations

from datetime import datetime, timezone
import os
from typing import Dict

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from app.ai_pipeline import (
    PipelineIngestRequest,
    PipelineIngestResult,
    run_ingestion_pipeline,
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
    title="EduSphere Grading, Analytics & AI Pipeline Service",
    version="0.2.0",
    description=(
        "Internal stateless service for deterministic MCQ grading, rubric score aggregation, "
        "safe CSV imports, certificate payload preparation, and the AI knowledge pipeline."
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
