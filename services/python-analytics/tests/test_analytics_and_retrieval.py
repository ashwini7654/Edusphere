"""Tests for FastAPI learning analytics, grounded retrieval, security boundaries, and metrics."""

from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app, get_metrics, get_orchestrator
from app.retrieval_service import (
    DeterministicMockLlmClient,
    InMemoryVectorRetriever,
    RetrievalOrchestrator,
    ServiceMetrics,
    SlidingWindowRateLimiter,
)

client = TestClient(app)
DATA_DIR = Path(__file__).resolve().parent.parent / "data"


def test_cohort_analytics_and_at_risk_classification() -> None:
    sample = json.loads((DATA_DIR / "sample_cohort.json").read_text(encoding="utf-8"))
    resp = client.post("/api/v1/analytics/cohort", json=sample)
    assert resp.status_code == 200
    body = resp.json()

    assert body["enrolled_count"] == 5
    assert body["completed_count"] == 2
    assert body["completion_rate_percent"] == 40.0
    assert body["performance"]["min_score_percent"] == 40.0
    assert body["performance"]["max_score_percent"] == 92.0
    assert body["high_risk_count"] >= 2
    assert len(body["at_risk_learners"]) == body["at_risk_count"]

    high_risk = next(l for l in body["learner_summaries"] if l["learner_id"] == "usr-205")
    assert high_risk["risk_level"] == "high"
    assert any("Inactive" in reason for reason in high_risk["reasons"])


def test_empty_cohort_and_invalid_input_rejected() -> None:
    empty_resp = client.post(
        "/api/v1/analytics/cohort",
        json={"course_id": "c1", "cohort_name": "Empty", "learners": []},
    )
    assert empty_resp.status_code == 422

    bad_learner = client.post(
        "/api/v1/analytics/learner",
        json={
            "learner_id": "u1",
            "learner_label": "Bad Score",
            "lessons_completed": 1,
            "lessons_required": 3,
            "average_score_percent": 150,  # out of range
            "days_since_last_activity": 2,
        },
    )
    assert bad_learner.status_code == 422


def test_retrieve_and_answer_grounded_success() -> None:
    resp = client.post(
        "/api/v1/ai/retrieve-and-answer",
        json={
            "tenant_id": "tenant-orion",
            "role": "learner",
            "query": "How does horizontal scaling work with stateless replicas?",
            "top_k": 2,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["degraded"] is False
    assert len(body["evidence"]) == 2
    assert body["evidence"][0]["title"] == "Stateless Services & Horizontal Scaling"
    assert 0.0 <= body["confidence"] <= 1.0
    assert "disclaimer" in body


def test_retrieval_enforces_tenant_and_role_isolation() -> None:
    # Learner in tenant-orion must NEVER see tenant-external-b, author_only, or deleted chunks
    resp = client.post(
        "/api/v1/ai/retrieve-and-answer",
        json={
            "tenant_id": "tenant-orion",
            "role": "learner",
            "query": "confidential tenant B rubric calibration deprecated scaling",
            "top_k": 5,
        },
    )
    assert resp.status_code == 200
    titles = [e["title"] for e in resp.json()["evidence"]]
    assert "Confidential External Tenant Playbook" not in titles
    assert "Internal Rubric Calibration Guide" not in titles
    assert "Deleted Deprecated Lesson" not in titles

    # Course author CAN see Internal Rubric Calibration Guide, still not tenant B
    author_resp = client.post(
        "/api/v1/ai/retrieve-and-answer",
        json={
            "tenant_id": "tenant-orion",
            "role": "course_author",
            "query": "rubric weights calibration authoring",
            "top_k": 5,
        },
    )
    assert author_resp.status_code == 200
    author_titles = [e["title"] for e in author_resp.json()["evidence"]]
    assert "Internal Rubric Calibration Guide" in author_titles
    assert "Confidential External Tenant Playbook" not in author_titles


def test_provider_failure_degrades_gracefully_and_updates_metrics() -> None:
    isolated_metrics = ServiceMetrics()
    isolated_orch = RetrievalOrchestrator(
        retriever=InMemoryVectorRetriever(),
        llm_client=DeterministicMockLlmClient(),
        metrics=isolated_metrics,
        rate_limiter=SlidingWindowRateLimiter(max_requests=2, window_seconds=60),
        max_retries=1,
    )
    app.dependency_overrides[get_metrics] = lambda: isolated_metrics
    app.dependency_overrides[get_orchestrator] = lambda: isolated_orch
    try:
        secret_phrase = "SUPER_SECRET_PROMPT_VALUE_9911"
        resp = client.post(
            "/api/v1/ai/retrieve-and-answer",
            json={
                "tenant_id": "tenant-orion",
                "role": "learner",
                "query": f"Explain scaling {secret_phrase}",
                "simulate_provider_error": True,
            },
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["degraded"] is True
        assert body["provider"] == "fallback"
        assert len(body["evidence"]) > 0

        # Second call hits success
        client.post(
            "/api/v1/ai/retrieve-and-answer",
            json={
                "tenant_id": "tenant-orion",
                "role": "learner",
                "query": "stateless scaling",
            },
        )

        # Third call hits rate limit (429)
        limited = client.post(
            "/api/v1/ai/retrieve-and-answer",
            json={
                "tenant_id": "tenant-orion",
                "role": "learner",
                "query": "another request",
            },
        )
        assert limited.status_code == 429

        metrics_resp = client.get("/api/v1/metrics")
        assert metrics_resp.status_code == 200
        metrics_body = metrics_resp.json()
        assert metrics_body["total_requests"] == 3
        assert metrics_body["fallback_responses"] == 1
        assert metrics_body["successful_requests"] == 1
        assert metrics_body["rate_limited_requests"] == 1
        assert secret_phrase not in json.dumps(metrics_body)
    finally:
        app.dependency_overrides.clear()
