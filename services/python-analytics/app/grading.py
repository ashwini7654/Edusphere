"""Deterministic MCQ grading, weighted rubric aggregation, and certificate payload helpers."""

from __future__ import annotations

import hashlib
import json
from typing import Dict, List, Optional

from pydantic import BaseModel, Field, field_validator


class McqAnswerKeyItem(BaseModel):
    question_id: str = Field(..., min_length=1, max_length=100)
    correct_option_id: str = Field(..., min_length=1, max_length=64)
    points: float = Field(default=1.0, gt=0, le=1000)


class McqGradingRequest(BaseModel):
    assessment_id: str = Field(..., min_length=1, max_length=100)
    answer_key: List[McqAnswerKeyItem] = Field(..., min_length=1)
    responses: Dict[str, str] = Field(default_factory=dict)
    passing_score_percent: float = Field(default=70.0, ge=0, le=100)

    @field_validator("answer_key")
    @classmethod
    def ensure_unique_question_ids(
        cls, items: List[McqAnswerKeyItem]
    ) -> List[McqAnswerKeyItem]:
        seen = set()
        for item in items:
            qid = item.question_id.strip()
            if not qid:
                raise ValueError("question_id cannot be blank")
            if qid in seen:
                raise ValueError(f"Duplicate question_id detected: '{qid}'")
            seen.add(qid)
        return items


class McqQuestionBreakdown(BaseModel):
    question_id: str
    selected_option_id: Optional[str]
    is_correct: bool
    points_awarded: float
    points_possible: float


class McqGradingResult(BaseModel):
    assessment_id: str
    total_questions: int
    answered_count: int
    correct_count: int
    points_awarded: float
    points_possible: float
    score_percent: float
    passing_score_percent: float
    passed: bool
    breakdown: List[McqQuestionBreakdown]


def grade_mcq(req: McqGradingRequest) -> McqGradingResult:
    """Grade MCQ responses deterministically against an authoritative answer key."""
    key_ids = {item.question_id.strip() for item in req.answer_key}
    unknown_ids = sorted(set(req.responses.keys()) - key_ids)
    if unknown_ids:
        raise ValueError(
            f"Responses contain unknown question_id(s): {', '.join(unknown_ids)}"
        )

    breakdown: List[McqQuestionBreakdown] = []
    correct_count = 0
    answered_count = 0
    points_awarded = 0.0
    points_possible = 0.0

    for item in req.answer_key:
        qid = item.question_id.strip()
        selected_raw = req.responses.get(qid)
        selected = selected_raw.strip() if isinstance(selected_raw, str) and selected_raw.strip() else None
        is_correct = selected is not None and selected == item.correct_option_id.strip()

        if selected is not None:
            answered_count += 1
        if is_correct:
            correct_count += 1
            awarded = item.points
        else:
            awarded = 0.0

        points_awarded += awarded
        points_possible += item.points
        breakdown.append(
            McqQuestionBreakdown(
                question_id=qid,
                selected_option_id=selected,
                is_correct=is_correct,
                points_awarded=round(awarded, 4),
                points_possible=round(item.points, 4),
            )
        )

    score_percent = (
        0.0 if points_possible == 0 else round((points_awarded / points_possible) * 100, 2)
    )
    return McqGradingResult(
        assessment_id=req.assessment_id,
        total_questions=len(req.answer_key),
        answered_count=answered_count,
        correct_count=correct_count,
        points_awarded=round(points_awarded, 4),
        points_possible=round(points_possible, 4),
        score_percent=score_percent,
        passing_score_percent=req.passing_score_percent,
        passed=score_percent >= req.passing_score_percent,
        breakdown=breakdown,
    )


class RubricCriterionInput(BaseModel):
    criterion_id: str = Field(..., min_length=1, max_length=100)
    label: str = Field(..., min_length=1, max_length=160)
    max_points: float = Field(..., gt=0, le=1000)
    points_awarded: float = Field(..., ge=0, le=1000)
    weight: float = Field(default=1.0, gt=0, le=100)

    @field_validator("points_awarded")
    @classmethod
    def check_points_bounded(cls, v: float, info) -> float:
        max_pts = info.data.get("max_points")
        if max_pts is not None and v > max_pts:
            raise ValueError(
                f"points_awarded ({v}) cannot exceed max_points ({max_pts})"
            )
        return v


class RubricGradingRequest(BaseModel):
    assignment_id: str = Field(..., min_length=1, max_length=100)
    criteria: List[RubricCriterionInput] = Field(..., min_length=1)
    passing_score_percent: float = Field(default=70.0, ge=0, le=100)

    @field_validator("criteria")
    @classmethod
    def ensure_unique_criteria(
        cls, items: List[RubricCriterionInput]
    ) -> List[RubricCriterionInput]:
        seen = set()
        for c in items:
            if c.criterion_id in seen:
                raise ValueError(f"Duplicate criterion_id: '{c.criterion_id}'")
            seen.add(c.criterion_id)
        return items


class RubricCriterionResult(BaseModel):
    criterion_id: str
    label: str
    ratio: float
    weighted_points: float
    weighted_max: float


class RubricGradingResult(BaseModel):
    assignment_id: str
    raw_points_awarded: float
    raw_points_possible: float
    weighted_points_awarded: float
    weighted_points_possible: float
    score_percent: float
    passed: bool
    criteria_breakdown: List[RubricCriterionResult]


def aggregate_rubric(req: RubricGradingRequest) -> RubricGradingResult:
    """Calculate weighted rubric score with strict bounds checking."""
    raw_awarded = 0.0
    raw_possible = 0.0
    weighted_awarded = 0.0
    weighted_possible = 0.0
    breakdown: List[RubricCriterionResult] = []

    for c in req.criteria:
        if c.points_awarded < 0 or c.points_awarded > c.max_points:
            raise ValueError(
                f"Criterion '{c.criterion_id}' points_awarded ({c.points_awarded}) out of bounds [0, {c.max_points}]"
            )
        ratio = c.points_awarded / c.max_points
        w_pts = c.points_awarded * c.weight
        w_max = c.max_points * c.weight

        raw_awarded += c.points_awarded
        raw_possible += c.max_points
        weighted_awarded += w_pts
        weighted_possible += w_max
        breakdown.append(
            RubricCriterionResult(
                criterion_id=c.criterion_id,
                label=c.label,
                ratio=round(ratio, 4),
                weighted_points=round(w_pts, 4),
                weighted_max=round(w_max, 4),
            )
        )

    score_percent = (
        0.0 if weighted_possible == 0 else round((weighted_awarded / weighted_possible) * 100, 2)
    )
    return RubricGradingResult(
        assignment_id=req.assignment_id,
        raw_points_awarded=round(raw_awarded, 4),
        raw_points_possible=round(raw_possible, 4),
        weighted_points_awarded=round(weighted_awarded, 4),
        weighted_points_possible=round(weighted_possible, 4),
        score_percent=score_percent,
        passed=score_percent >= req.passing_score_percent,
        criteria_breakdown=breakdown,
    )


class CertificatePrepareRequest(BaseModel):
    learner_id: str = Field(..., min_length=1, max_length=100)
    learner_name: str = Field(..., min_length=2, max_length=160)
    course_id: str = Field(..., min_length=1, max_length=100)
    course_code: str = Field(..., min_length=2, max_length=32)
    course_title: str = Field(..., min_length=3, max_length=200)
    completed_at: str = Field(..., min_length=10, max_length=40)
    final_score_percent: float = Field(..., ge=0, le=100)


class CertificatePrepareResult(BaseModel):
    canonical_payload: Dict[str, object]
    verification_checksum: str
    verification_code: str


def prepare_certificate_payload(
    req: CertificatePrepareRequest,
) -> CertificatePrepareResult:
    """Build deterministic canonical certificate JSON and SHA-256 verification checksum."""
    canonical_payload: Dict[str, object] = {
        "completed_at": req.completed_at.strip(),
        "course_code": req.course_code.strip().upper(),
        "course_id": req.course_id.strip(),
        "course_title": req.course_title.strip(),
        "final_score_percent": round(req.final_score_percent, 2),
        "issuer": "EduSphere",
        "learner_id": req.learner_id.strip(),
        "learner_name": req.learner_name.strip(),
        "schema_version": "1.0",
    }
    serialized = json.dumps(canonical_payload, sort_keys=True, separators=(",", ":"))
    checksum = hashlib.sha256(serialized.encode("utf-8")).hexdigest()
    code_prefix = "".join(ch for ch in str(canonical_payload["course_code"]) if ch.isalnum())[:6]
    verification_code = f"EDU-{code_prefix}-{checksum[:8].upper()}"

    return CertificatePrepareResult(
        canonical_payload=canonical_payload,
        verification_checksum=checksum,
        verification_code=verification_code,
    )
