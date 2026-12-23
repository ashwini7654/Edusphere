"""Grounded model and vector retrieval service with DI, rate limits, fallback, and metrics."""

from __future__ import annotations

from abc import ABC, abstractmethod
import asyncio
from datetime import datetime, timezone
import math
import os
import time
from typing import Dict, List, Optional

from pydantic import BaseModel, Field

from app.ai_pipeline import generate_deterministic_embedding


def cosine_similarity(a: List[float], b: List[float]) -> float:
    if len(a) != len(b) or not a:
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    denom = norm_a * norm_b
    return 0.0 if denom == 0 else dot / denom


class IndexedChunk(BaseModel):
    chunk_id: str
    document_id: str
    tenant_id: str
    title: str
    section: str
    content: str
    allowed_roles: List[str]
    deleted: bool = False
    expires_at: Optional[datetime] = None
    embedding: List[float] = Field(default_factory=list)


class EvidenceReference(BaseModel):
    chunk_id: str
    document_id: str
    title: str
    section: str
    similarity_score: float


class RetrieveAndAnswerRequest(BaseModel):
    tenant_id: str = Field(..., min_length=1, max_length=100)
    role: str = Field(..., min_length=1, max_length=40)
    query: str = Field(..., min_length=3, max_length=1500)
    top_k: int = Field(default=3, ge=1, le=10)
    simulate_provider_error: bool = Field(
        default=False,
        description="Optional testing flag to verify model fallback / graceful degradation",
    )


class RetrieveAndAnswerResponse(BaseModel):
    answer: str
    evidence: List[EvidenceReference]
    confidence: float
    provider: str
    model: str
    degraded: bool
    disclaimer: str
    latency_ms: float
    estimated_tokens: int


class BaseRetriever(ABC):
    @abstractmethod
    def retrieve(
        self, tenant_id: str, role: str, query: str, top_k: int
    ) -> List[EvidenceReference]:
        """Return strictly tenant- and role-authorized evidence chunks."""


class InMemoryVectorRetriever(BaseRetriever):
    """Deterministic in-memory vector retriever reusing app.ai_pipeline embeddings."""

    def __init__(self, chunks: Optional[List[IndexedChunk]] = None) -> None:
        self._chunks: List[IndexedChunk] = []
        for chunk in chunks or _default_seed_chunks():
            emb = chunk.embedding or generate_deterministic_embedding(chunk.content)
            self._chunks.append(chunk.model_copy(update={"embedding": emb}))

    def add_chunk(self, chunk: IndexedChunk) -> None:
        emb = chunk.embedding or generate_deterministic_embedding(chunk.content)
        self._chunks.append(chunk.model_copy(update={"embedding": emb}))

    def retrieve(
        self, tenant_id: str, role: str, query: str, top_k: int
    ) -> List[EvidenceReference]:
        query_vec = generate_deterministic_embedding(query)
        now = datetime.now(timezone.utc)
        scored: List[EvidenceReference] = []

        for chunk in self._chunks:
            # Strict ACL & lifecycle filters before ranking
            if chunk.tenant_id != tenant_id:
                continue
            if role not in chunk.allowed_roles:
                continue
            if chunk.deleted:
                continue
            if chunk.expires_at is not None and chunk.expires_at <= now:
                continue

            score = round(cosine_similarity(query_vec, chunk.embedding), 4)
            scored.append(
                EvidenceReference(
                    chunk_id=chunk.chunk_id,
                    document_id=chunk.document_id,
                    title=chunk.title,
                    section=chunk.section,
                    similarity_score=score,
                )
            )

        scored.sort(key=lambda r: r.similarity_score, reverse=True)
        return scored[:top_k]


class BaseLlmClient(ABC):
    name: str
    model: str

    @abstractmethod
    async def generate(
        self, query: str, evidence: List[EvidenceReference], simulate_error: bool = False
    ) -> str:
        """Produce a grounded response from retrieved evidence."""


class DeterministicMockLlmClient(BaseLlmClient):
    """Zero-key deterministic mock model suitable for CI and local demos."""

    def __init__(self, model: str = "edusphere-mock-v1") -> None:
        self.name = "mock"
        self.model = model

    async def generate(
        self, query: str, evidence: List[EvidenceReference], simulate_error: bool = False
    ) -> str:
        if simulate_error:
            raise RuntimeError("Upstream LLM provider unavailable (simulated)")
        if not evidence:
            return (
                "No authorized course evidence matched your query. "
                "Try rephrasing with course terminology or ask an instructor."
            )
        titles = ", ".join(ref.title for ref in evidence)
        return (
            f"Based on authorized EduSphere materials ({titles}), "
            f"review the cited sections to answer: '{query[:120]}'."
        )


class ServiceMetrics:
    """Lightweight operational metrics without storing any raw prompt text or PII."""

    def __init__(self) -> None:
        self.total_requests = 0
        self.successful_requests = 0
        self.fallback_responses = 0
        self.rate_limited_requests = 0
        self.estimated_tokens_total = 0
        self._total_latency_ms = 0.0

    def record_request(
        self, latency_ms: float, estimated_tokens: int, degraded: bool
    ) -> None:
        self.total_requests += 1
        self._total_latency_ms += latency_ms
        self.estimated_tokens_total += estimated_tokens
        if degraded:
            self.fallback_responses += 1
        else:
            self.successful_requests += 1

    def record_rate_limit(self) -> None:
        self.total_requests += 1
        self.rate_limited_requests += 1

    def snapshot(self) -> Dict[str, object]:
        completed = self.successful_requests + self.fallback_responses
        avg_latency = round(self._total_latency_ms / completed, 2) if completed else 0.0
        return {
            "total_requests": self.total_requests,
            "successful_requests": self.successful_requests,
            "fallback_responses": self.fallback_responses,
            "rate_limited_requests": self.rate_limited_requests,
            "estimated_tokens_total": self.estimated_tokens_total,
            "avg_latency_ms": avg_latency,
        }


class SlidingWindowRateLimiter:
    def __init__(self, max_requests: int = 30, window_seconds: float = 60.0) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: Dict[str, List[float]] = {}

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        recent = [ts for ts in self._hits.get(key, []) if ts > cutoff]
        if len(recent) >= self.max_requests:
            self._hits[key] = recent
            return False
        recent.append(now)
        self._hits[key] = recent
        return True


class RateLimitExceededError(Exception):
    """Raised when a caller exceeds the configured AI request budget."""


class RetrievalOrchestrator:
    def __init__(
        self,
        retriever: BaseRetriever,
        llm_client: BaseLlmClient,
        metrics: ServiceMetrics,
        rate_limiter: SlidingWindowRateLimiter,
        max_concurrency: int = 4,
        timeout_seconds: float = 3.0,
        max_retries: int = 1,
    ) -> None:
        self.retriever = retriever
        self.llm_client = llm_client
        self.metrics = metrics
        self.rate_limiter = rate_limiter
        self._semaphore = asyncio.Semaphore(max_concurrency)
        self.timeout_seconds = timeout_seconds
        self.max_retries = max_retries

    async def answer(self, req: RetrieveAndAnswerRequest) -> RetrieveAndAnswerResponse:
        rate_key = f"{req.tenant_id}:{req.role}"
        if not self.rate_limiter.allow(rate_key):
            self.metrics.record_rate_limit()
            raise RateLimitExceededError("AI retrieval rate limit exceeded")

        start = time.perf_counter()
        evidence = self.retriever.retrieve(
            tenant_id=req.tenant_id,
            role=req.role,
            query=req.query,
            top_k=req.top_k,
        )

        # Estimate tokens conservatively (~4 chars per token)
        estimated_tokens = max(1, (len(req.query) + sum(len(e.title) for e in evidence)) // 4)
        top_score = evidence[0].similarity_score if evidence else 0.0
        confidence = round(max(0.0, min(1.0, top_score)), 2)

        ai_enabled = os.getenv("AI_ENABLED", "true").lower() not in ("false", "0")
        degraded = False
        provider_name = self.llm_client.name
        model_name = self.llm_client.model

        if not ai_enabled:
            degraded = True
            provider_name = "fallback"
            model_name = "deterministic-extractive-v1"
            answer_text = (
                "AI synthesis is currently disabled; returning matching source references only."
                if evidence
                else "AI synthesis is currently disabled and no matching sources were found."
            )
        else:
            answer_text = ""
            last_error: Optional[Exception] = None
            async with self._semaphore:
                for attempt in range(self.max_retries + 1):
                    try:
                        answer_text = await asyncio.wait_for(
                            self.llm_client.generate(
                                query=req.query,
                                evidence=evidence,
                                simulate_error=req.simulate_provider_error,
                            ),
                            timeout=self.timeout_seconds,
                        )
                        last_error = None
                        break
                    except Exception as exc:  # noqa: BLE001 — degrade gracefully
                        last_error = exc
                        if attempt < self.max_retries:
                            await asyncio.sleep(0.02 * (attempt + 1))

            if last_error is not None:
                degraded = True
                provider_name = "fallback"
                model_name = "deterministic-extractive-v1"
                answer_text = (
                    "Model provider unavailable; degraded gracefully to verified source references only."
                    if evidence
                    else "Model provider unavailable; core LMS workflows remain fully operational."
                )

        elapsed_ms = round((time.perf_counter() - start) * 1000, 2)
        self.metrics.record_request(
            latency_ms=elapsed_ms,
            estimated_tokens=estimated_tokens,
            degraded=degraded,
        )

        return RetrieveAndAnswerResponse(
            answer=answer_text,
            evidence=evidence,
            confidence=confidence,
            provider=provider_name,
            model=model_name,
            degraded=degraded,
            disclaimer=(
                "AI-assisted response grounded in retrieved course references. "
                "Verify authoritative grades, unlocks, and policies in the LMS."
            ),
            latency_ms=elapsed_ms,
            estimated_tokens=estimated_tokens,
        )


def _default_seed_chunks() -> List[IndexedChunk]:
    return [
        IndexedChunk(
            chunk_id="chunk-cld-1",
            document_id="doc-cld-l1",
            tenant_id="tenant-orion",
            title="Stateless Services & Horizontal Scaling",
            section="Core Architecture Principles",
            content=(
                "Separate compute from durable state using Redis and PostgreSQL so "
                "any healthy replica can serve requests during horizontal scaling."
            ),
            allowed_roles=["learner", "instructor", "course_author", "assessor", "admin"],
        ),
        IndexedChunk(
            chunk_id="chunk-sec-1",
            document_id="doc-sec-l1",
            tenant_id="tenant-orion",
            title="Server-Side Policy Enforcement",
            section="Trust Boundaries & Authorization",
            content=(
                "Frontend route guards are usability aids only. RBAC, prerequisites, "
                "and attempt limits must be enforced inside authoritative API transactions."
            ),
            allowed_roles=["learner", "instructor", "course_author", "assessor", "admin"],
        ),
        IndexedChunk(
            chunk_id="chunk-author-1",
            document_id="doc-author-policy",
            tenant_id="tenant-orion",
            title="Internal Rubric Calibration Guide",
            section="Authoring Policies",
            content=(
                "Calibrate rubric weights and answer keys confidentially before "
                "publishing assessments to cohorts."
            ),
            allowed_roles=["course_author", "instructor", "admin"],
        ),
        IndexedChunk(
            chunk_id="chunk-tenant-b-1",
            document_id="doc-tenant-b",
            tenant_id="tenant-external-b",
            title="Confidential External Tenant Playbook",
            section="Private Operations",
            content=(
                "Confidential tenant B horizontal scaling notes must never leak "
                "to tenant-orion learners."
            ),
            allowed_roles=["learner", "instructor", "admin"],
        ),
        IndexedChunk(
            chunk_id="chunk-deleted-1",
            document_id="doc-deleted",
            tenant_id="tenant-orion",
            title="Deleted Deprecated Lesson",
            section="Archived",
            content="Deprecated scaling notes that have been soft-deleted.",
            allowed_roles=["learner", "instructor", "admin"],
            deleted=True,
        ),
    ]
