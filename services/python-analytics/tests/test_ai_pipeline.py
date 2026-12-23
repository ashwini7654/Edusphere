"""Tests for the reproducible AI data & knowledge ingestion pipeline."""

from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.ai_pipeline import (
    EMBEDDING_DIMENSION,
    generate_deterministic_embedding,
    normalize_text,
)
from app.main import app

client = TestClient(app)
DATA_DIR = Path(__file__).resolve().parent.parent / "data"


def test_normalize_and_deterministic_384_embedding() -> None:
    cleaned = normalize_text("  Hello\x00   world\t\nEduSphere!  ")
    assert cleaned == "Hello world EduSphere!"

    v1 = generate_deterministic_embedding("stateless horizontal scaling redis")
    v2 = generate_deterministic_embedding("stateless horizontal scaling redis")
    assert len(v1) == EMBEDDING_DIMENSION
    assert v1 == v2


def test_pipeline_ingest_sample_dataset_and_idempotent_rerun() -> None:
    dataset = json.loads(
        (DATA_DIR / "sample_knowledge_v1.json").read_text(encoding="utf-8")
    )
    docs = dataset["documents"]

    # First run processes all 3 documents
    first = client.post(
        "/api/v1/pipeline/ingest",
        json={"batch_id": "run-1", "documents": docs, "known_hashes": {}},
    )
    assert first.status_code == 200
    body1 = first.json()
    assert body1["processed_count"] == 3
    assert body1["skipped_unchanged_count"] == 0
    assert body1["failed_count"] == 0
    assert len(body1["chunks"]) >= 3
    assert body1["chunks"][0]["embedding_dimension"] == 384
    assert body1["resumable_cursor"] == "doc-author-policy"

    # Re-running the exact same batch with updated_hashes skips unchanged records
    second = client.post(
        "/api/v1/pipeline/ingest",
        json={
            "batch_id": "run-2",
            "documents": docs,
            "known_hashes": body1["updated_hashes"],
        },
    )
    assert second.status_code == 200
    body2 = second.json()
    assert body2["processed_count"] == 0
    assert body2["skipped_unchanged_count"] == 3
    assert body2["chunks"] == []


def test_pipeline_handles_duplicates_empty_content_and_throttling() -> None:
    docs = [
        {
            "document_id": "d-ok",
            "title": "Valid Lesson",
            "content": "Bounded retries protect upstream services from cascading failures.",
        },
        {
            "document_id": "d-ok",  # Duplicate event inside same batch
            "title": "Valid Lesson Duplicate",
            "content": "Bounded retries protect upstream services from cascading failures.",
        },
        {
            "document_id": "d-empty",
            "title": "Empty Lesson",
            "content": "   \n\t  ",
        },
        {
            "document_id": "d-throttled",
            "title": "Throttled Lesson",
            "content": "This document simulates transient provider throttling.",
        },
    ]

    resp = client.post(
        "/api/v1/pipeline/ingest",
        json={
            "batch_id": "edge-batch",
            "documents": docs,
            "simulate_throttle_doc_ids": ["d-throttled"],
            "max_retries": 2,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["processed_count"] == 1
    assert body["skipped_duplicate_count"] == 1
    assert body["failed_count"] == 2
    failure_map = {f["document_id"]: f for f in body["failures"]}
    assert failure_map["d-empty"]["retryable"] is False
    assert failure_map["d-throttled"]["retryable"] is True
    assert "3 attempt(s)" in failure_map["d-throttled"]["reason"]
