"""Tests for MCQ grading, rubric aggregation, CSV imports, certificate prep, and benchmark."""

from __future__ import annotations

import json
from pathlib import Path
import time

from fastapi.testclient import TestClient

from app.csv_import import sanitize_csv_cell
from app.main import app

client = TestClient(app)
DATA_DIR = Path(__file__).resolve().parent.parent / "data"


def test_mcq_grading_success_and_breakdown() -> None:
    sample = json.loads((DATA_DIR / "sample_mcq_request.json").read_text(encoding="utf-8"))
    response = client.post("/api/v1/grading/mcq", json=sample)
    assert response.status_code == 200
    body = response.json()
    assert body["total_questions"] == 3
    assert body["correct_count"] == 2
    assert body["points_awarded"] == 3.0
    assert body["points_possible"] == 5.0
    assert body["score_percent"] == 60.0
    assert body["passed"] is False
    assert len(body["breakdown"]) == 3


def test_mcq_grading_rejects_duplicate_and_unknown_question_ids() -> None:
    dup_payload = {
        "assessment_id": "dup-test",
        "answer_key": [
            {"question_id": "q1", "correct_option_id": "a", "points": 1},
            {"question_id": "q1", "correct_option_id": "b", "points": 1},
        ],
        "responses": {"q1": "a"},
    }
    assert client.post("/api/v1/grading/mcq", json=dup_payload).status_code == 422

    unknown_payload = {
        "assessment_id": "unk-test",
        "answer_key": [{"question_id": "q1", "correct_option_id": "a", "points": 1}],
        "responses": {"q99": "a"},
    }
    resp = client.post("/api/v1/grading/mcq", json=unknown_payload)
    assert resp.status_code == 400
    assert "unknown question_id" in resp.json()["detail"].lower()


def test_rubric_aggregation_success_and_bounds_rejection() -> None:
    valid_payload = {
        "assignment_id": "cld-asg-1",
        "passing_score_percent": 70,
        "criteria": [
            {"criterion_id": "c1", "label": "Design", "max_points": 40, "points_awarded": 36, "weight": 2},
            {"criterion_id": "c2", "label": "Clarity", "max_points": 20, "points_awarded": 14, "weight": 1},
        ],
    }
    resp = client.post("/api/v1/grading/rubric", json=valid_payload)
    assert resp.status_code == 200
    body = resp.json()
    assert body["weighted_points_awarded"] == 86.0
    assert body["weighted_points_possible"] == 100.0
    assert body["score_percent"] == 86.0
    assert body["passed"] is True

    # Out-of-range points_awarded > max_points rejected cleanly
    invalid_payload = {
        "assignment_id": "cld-asg-1",
        "criteria": [
            {"criterion_id": "c1", "label": "Design", "max_points": 20, "points_awarded": 25},
        ],
    }
    assert client.post("/api/v1/grading/rubric", json=invalid_payload).status_code == 422


def test_csv_import_roster_and_questions_success() -> None:
    roster_csv = (DATA_DIR / "sample_roster.csv").read_text(encoding="utf-8")
    resp = client.post(
        "/api/v1/imports/csv",
        json={"import_type": "roster", "csv_content": roster_csv},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["imported_count"] == 3
    assert body["skipped_count"] == 0
    assert body["errors"] == []

    q_csv = (DATA_DIR / "sample_questions.csv").read_text(encoding="utf-8")
    q_resp = client.post(
        "/api/v1/imports/csv",
        json={"import_type": "questions", "csv_content": q_csv},
    )
    assert q_resp.status_code == 200
    assert q_resp.json()["imported_count"] == 3


def test_csv_import_handles_empty_missing_columns_duplicates_and_malformed_rows() -> None:
    # Empty CSV -> 400
    empty_resp = client.post(
        "/api/v1/imports/csv",
        json={"import_type": "roster", "csv_content": "   "},
    )
    assert empty_resp.status_code == 400

    # Missing required columns -> 400
    missing_col_resp = client.post(
        "/api/v1/imports/csv",
        json={"import_type": "roster", "csv_content": "learner_id,email\n1,a@b.com"},
    )
    assert missing_col_resp.status_code == 400
    assert "display_name" in missing_col_resp.json()["detail"]

    # Mixed valid + duplicate ID + bad email + malformed extra column
    mixed_csv = "\n".join(
        [
            "learner_id,email,display_name,course_code",
            "u1,ok@example.com,Valid One,CLD-101",
            "u1,dup@example.com,Duplicate ID,CLD-101",
            "u2,not-an-email,Bad Email,CLD-101",
            "u3,good@example.com,Extra Col,CLD-101,UNEXPECTED",
        ]
    )
    resp = client.post(
        "/api/v1/imports/csv",
        json={"import_type": "roster", "csv_content": mixed_csv},
    )
    assert resp.status_code == 200
    report = resp.json()
    assert report["imported_count"] == 1
    assert report["skipped_count"] == 3
    assert [e["row_number"] for e in report["errors"]] == [3, 4, 5]

    # Formula injection neutralization helper
    assert sanitize_csv_cell("=CMD|' /C calc'!A0").startswith("'=CMD")
    assert sanitize_csv_cell("normal text") == "normal text"


def test_certificate_prepare_is_deterministic() -> None:
    payload = {
        "learner_id": "usr-learner-1",
        "learner_name": "Maya Lin",
        "course_id": "cloud-foundations",
        "course_code": "cld-101",
        "course_title": "Cloud Architecture Foundations",
        "completed_at": "2026-12-23T12:00:00Z",
        "final_score_percent": 92.5,
    }
    r1 = client.post("/api/v1/certificates/prepare", json=payload)
    r2 = client.post("/api/v1/certificates/prepare", json=payload)
    assert r1.status_code == 200
    assert r1.json() == r2.json()
    assert len(r1.json()["verification_checksum"]) == 64
    assert r1.json()["verification_code"].startswith("EDU-CLD101-")


def test_mcq_grading_batch_benchmark_1000_items() -> None:
    answer_key = [
        {"question_id": f"q{i}", "correct_option_id": "b", "points": 1.0}
        for i in range(1000)
    ]
    responses = {f"q{i}": ("b" if i % 5 != 0 else "a") for i in range(1000)}

    start = time.perf_counter()
    resp = client.post(
        "/api/v1/grading/mcq",
        json={
            "assessment_id": "bench-1000",
            "answer_key": answer_key,
            "responses": responses,
            "passing_score_percent": 70,
        },
    )
    elapsed_ms = (time.perf_counter() - start) * 1000

    assert resp.status_code == 200
    body = resp.json()
    assert body["total_questions"] == 1000
    assert body["correct_count"] == 800
    assert body["score_percent"] == 80.0
    assert body["passed"] is True
    assert elapsed_ms < 2000  # generous CI guard
