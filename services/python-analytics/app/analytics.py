"""Transparent learning analytics and rule-based at-risk indicators for EduSphere."""

from __future__ import annotations

import statistics
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, Field

RiskLevel = Literal["low", "medium", "high"]

# Explicit, auditable thresholds used to classify at-risk learners.
RISK_THRESHOLDS: Dict[str, float] = {
    "low_progress_percent": 40.0,
    "critical_progress_percent": 20.0,
    "inactive_days_warning": 7,
    "inactive_days_critical": 14,
    "low_score_percent": 65.0,
    "overdue_assignments_warning": 1,
    "overdue_assignments_critical": 2,
}


class LearnerRecordInput(BaseModel):
    learner_id: str = Field(..., min_length=1, max_length=100)
    learner_label: str = Field(..., min_length=1, max_length=160)
    lessons_completed: int = Field(..., ge=0)
    lessons_required: int = Field(..., ge=1)
    average_score_percent: float = Field(..., ge=0, le=100)
    assessment_passed: bool = False
    overdue_assignments: int = Field(default=0, ge=0)
    days_since_last_activity: int = Field(..., ge=0)
    passing_score_percent: float = Field(default=70.0, ge=0, le=100)


class LearnerRiskSummary(BaseModel):
    learner_id: str
    learner_label: str
    progress_percent: float
    lessons_completed: int
    lessons_required: int
    average_score_percent: float
    days_since_last_activity: int
    overdue_assignments: int
    completed_course: bool
    risk_score: int
    risk_level: RiskLevel
    reasons: List[str]


class CohortAnalyticsRequest(BaseModel):
    course_id: str = Field(..., min_length=1, max_length=100)
    cohort_name: str = Field(..., min_length=1, max_length=160)
    passing_score_percent: float = Field(default=70.0, ge=0, le=100)
    learners: List[LearnerRecordInput] = Field(..., min_length=1)


class CohortPerformanceStats(BaseModel):
    mean_score_percent: float
    median_score_percent: float
    min_score_percent: float
    max_score_percent: float
    pass_rate_percent: float


class CohortAnalyticsResponse(BaseModel):
    course_id: str
    cohort_name: str
    enrolled_count: int
    completed_count: int
    completion_rate_percent: float
    performance: CohortPerformanceStats
    at_risk_count: int
    high_risk_count: int
    medium_risk_count: int
    thresholds_used: Dict[str, float]
    learner_summaries: List[LearnerRiskSummary]
    at_risk_learners: List[LearnerRiskSummary]


def compute_learner_summary(
    record: LearnerRecordInput,
    passing_threshold: Optional[float] = None,
) -> LearnerRiskSummary:
    """Compute progress, completion status, and transparent risk rules for one learner."""
    threshold = (
        passing_threshold
        if passing_threshold is not None
        else record.passing_score_percent
    )
    progress_pct = round(
        min(100.0, (record.lessons_completed / record.lessons_required) * 100.0), 2
    )
    completed_course = (
        record.lessons_completed >= record.lessons_required and record.assessment_passed
    )

    reasons: List[str] = []
    risk_score = 0

    if not completed_course:
        if progress_pct < RISK_THRESHOLDS["critical_progress_percent"]:
            risk_score += 3
            reasons.append(
                f"Critical low progress ({progress_pct}% < {RISK_THRESHOLDS['critical_progress_percent']}%)"
            )
        elif progress_pct < RISK_THRESHOLDS["low_progress_percent"]:
            risk_score += 2
            reasons.append(
                f"Low progress ({progress_pct}% < {RISK_THRESHOLDS['low_progress_percent']}%)"
            )

        if record.days_since_last_activity >= RISK_THRESHOLDS["inactive_days_critical"]:
            risk_score += 3
            reasons.append(
                f"Inactive for {record.days_since_last_activity} days (>= {int(RISK_THRESHOLDS['inactive_days_critical'])})"
            )
        elif record.days_since_last_activity >= RISK_THRESHOLDS["inactive_days_warning"]:
            risk_score += 1
            reasons.append(
                f"Reduced activity ({record.days_since_last_activity} days inactive)"
            )

    if record.average_score_percent < RISK_THRESHOLDS["low_score_percent"]:
        risk_score += 2
        reasons.append(
            f"Low average score ({record.average_score_percent}% < {RISK_THRESHOLDS['low_score_percent']}%)"
        )
    elif record.average_score_percent < threshold and not record.assessment_passed:
        risk_score += 1
        reasons.append(
            f"Below passing threshold ({record.average_score_percent}% < {threshold}%)"
        )

    if record.overdue_assignments >= RISK_THRESHOLDS["overdue_assignments_critical"]:
        risk_score += 2
        reasons.append(
            f"{record.overdue_assignments} overdue assignments (>= {int(RISK_THRESHOLDS['overdue_assignments_critical'])})"
        )
    elif record.overdue_assignments >= RISK_THRESHOLDS["overdue_assignments_warning"]:
        risk_score += 1
        reasons.append(f"{record.overdue_assignments} overdue assignment")

    if risk_score >= 4:
        risk_level: RiskLevel = "high"
    elif risk_score >= 2:
        risk_level = "medium"
    else:
        risk_level = "low"

    return LearnerRiskSummary(
        learner_id=record.learner_id,
        learner_label=record.learner_label,
        progress_percent=progress_pct,
        lessons_completed=record.lessons_completed,
        lessons_required=record.lessons_required,
        average_score_percent=round(record.average_score_percent, 2),
        days_since_last_activity=record.days_since_last_activity,
        overdue_assignments=record.overdue_assignments,
        completed_course=completed_course,
        risk_score=risk_score,
        risk_level=risk_level,
        reasons=reasons,
    )


def compute_cohort_analytics(req: CohortAnalyticsRequest) -> CohortAnalyticsResponse:
    """Compute cohort completion, score distribution, and at-risk learner list."""
    if not req.learners:
        raise ValueError("Cohort must contain at least one learner")

    summaries = [
        compute_learner_summary(l, passing_threshold=req.passing_score_percent)
        for l in req.learners
    ]
    scores = [s.average_score_percent for s in summaries]
    enrolled = len(summaries)
    completed = sum(1 for s in summaries if s.completed_course)
    passed_count = sum(
        1
        for l in req.learners
        if l.assessment_passed or l.average_score_percent >= req.passing_score_percent
    )

    at_risk = [s for s in summaries if s.risk_level in ("medium", "high")]
    high_risk = sum(1 for s in summaries if s.risk_level == "high")
    medium_risk = sum(1 for s in summaries if s.risk_level == "medium")

    return CohortAnalyticsResponse(
        course_id=req.course_id,
        cohort_name=req.cohort_name,
        enrolled_count=enrolled,
        completed_count=completed,
        completion_rate_percent=round((completed / enrolled) * 100.0, 2),
        performance=CohortPerformanceStats(
            mean_score_percent=round(statistics.mean(scores), 2),
            median_score_percent=round(statistics.median(scores), 2),
            min_score_percent=round(min(scores), 2),
            max_score_percent=round(max(scores), 2),
            pass_rate_percent=round((passed_count / enrolled) * 100.0, 2),
        ),
        at_risk_count=len(at_risk),
        high_risk_count=high_risk,
        medium_risk_count=medium_risk,
        thresholds_used=RISK_THRESHOLDS,
        learner_summaries=summaries,
        at_risk_learners=at_risk,
    )
