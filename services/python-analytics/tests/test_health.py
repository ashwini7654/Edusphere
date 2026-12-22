"""Smoke tests for health and readiness probes."""

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_endpoint() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == "edusphere-python-analytics"
    assert "timestamp" in payload


def test_ready_endpoint_defaults_to_mock_ai_provider() -> None:
    response = client.get("/ready")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ready"
    assert payload["ai_provider"] == "mock"
    assert payload["checks"]["database"] == "not_configured"
