"""Reproducible AI data & knowledge ingestion pipeline for EduSphere."""

from __future__ import annotations

import hashlib
import math
import re
import struct
import unicodedata
from typing import Dict, List, Literal, Optional, Set

from pydantic import BaseModel, Field

EMBEDDING_DIMENSION = 384
EMBEDDING_MODEL = "edusphere-hash-384"
EMBEDDING_VERSION = "v1"


def normalize_text(text: str) -> str:
    """Normalize unicode encoding, strip control chars, and collapse whitespace."""
    normalized = unicodedata.normalize("NFKC", text)
    normalized = "".join(
        ch for ch in normalized if ch in ("\n", "\t", " ") or ord(ch) >= 32
    )
    normalized = re.sub(r"\s+", " ", normalized).strip()
    return normalized


def compute_content_hash(normalized_text: str) -> str:
    return hashlib.sha256(normalized_text.encode("utf-8")).hexdigest()


def chunk_text(
    text: str, chunk_words: int = 80, overlap_words: int = 15
) -> List[Dict[str, object]]:
    """Split text into overlapping word windows preserving boundary context."""
    chunk_size = max(10, chunk_words)
    overlap = min(max(0, overlap_words), chunk_size - 1)
    words = text.split(" ") if text else []
    words = [w for w in words if w]
    if not words:
        return []

    step = chunk_size - overlap
    chunks: List[Dict[str, object]] = []
    start = 0
    idx = 0

    while start < len(words):
        end = min(start + chunk_size, len(words))
        chunks.append(
            {
                "chunk_index": idx,
                "content": " ".join(words[start:end]),
                "start_word": start,
                "end_word": end,
            }
        )
        if end >= len(words):
            break
        start += step
        idx += 1

    return chunks


def generate_deterministic_embedding(
    text: str, dimension: int = EMBEDDING_DIMENSION
) -> List[float]:
    """Generate a reproducible 384-dim L2-normalized token-hash TF vector.

    Matches the TypeScript embedder convention in apps/api/src/modules/retrieval/embedder.ts.
    """
    vec = [0.0] * dimension
    cleaned = re.sub(r"[^a-z0-9\s_-]+", " ", text.lower())
    tokens = [t for t in cleaned.split() if len(t) >= 2]
    if not tokens:
        return vec

    freqs: Dict[str, int] = {}
    for token in tokens:
        freqs[token] = freqs.get(token, 0) + 1

    for token, count in freqs.items():
        digest = hashlib.sha256(token.encode("utf-8")).digest()
        bucket_a = struct.unpack(">H", digest[0:2])[0] % dimension
        bucket_b = struct.unpack(">H", digest[2:4])[0] % dimension
        sign_a = 1.0 if (digest[4] & 1) == 0 else -1.0
        sign_b = 1.0 if (digest[5] & 1) == 0 else -1.0
        weight = 1.0 + math.log(count)
        vec[bucket_a] += sign_a * weight
        vec[bucket_b] += sign_b * weight * 0.5

    norm = math.sqrt(sum(v * v for v in vec))
    if norm > 0:
        vec = [round(v / norm, 6) for v in vec]
    return vec


class KnowledgeDocumentInput(BaseModel):
    document_id: str = Field(..., min_length=1, max_length=120)
    tenant_id: str = Field(default="tenant-orion", min_length=1, max_length=100)
    source_type: Literal["course", "lesson", "rubric", "policy", "handbook"] = "lesson"
    title: str = Field(..., min_length=1, max_length=200)
    content: str = Field(default="")
    access_scope: Literal["public", "enrolled", "author_only", "admin_only"] = "enrolled"
    allowed_roles: List[str] = Field(
        default_factory=lambda: ["learner", "instructor", "course_author", "assessor", "admin"]
    )
    version: int = Field(default=1, ge=1)


class PipelineIngestRequest(BaseModel):
    batch_id: str = Field(default="batch-local", min_length=1, max_length=100)
    documents: List[KnowledgeDocumentInput] = Field(..., min_length=1)
    known_hashes: Dict[str, str] = Field(
        default_factory=dict,
        description="Map of document_id -> previously indexed content_hash for idempotent skips",
    )
    chunk_words: int = Field(default=80, ge=10, le=500)
    overlap_words: int = Field(default=15, ge=0, le=100)
    simulate_throttle_doc_ids: List[str] = Field(
        default_factory=list,
        description="Optional IDs to simulate transient provider throttling for retry testing",
    )
    max_retries: int = Field(default=1, ge=0, le=3)


class IngestedChunk(BaseModel):
    chunk_id: str
    document_id: str
    tenant_id: str
    chunk_index: int
    content: str
    embedding_dimension: int
    embedding_model: str
    embedding_version: str
    embedding_preview: List[float]
    metadata: Dict[str, object]


class PipelineFailure(BaseModel):
    document_id: str
    reason: str
    retryable: bool


class PipelineIngestResult(BaseModel):
    batch_id: str
    total_received: int
    processed_count: int
    skipped_unchanged_count: int
    skipped_duplicate_count: int
    failed_count: int
    updated_hashes: Dict[str, str]
    resumable_cursor: Optional[str]
    chunks: List[IngestedChunk]
    failures: List[PipelineFailure]


def run_ingestion_pipeline(req: PipelineIngestRequest) -> PipelineIngestResult:
    """Execute idempotent normalization, dedup, chunking, and local embedding generation."""
    seen_event_ids: Set[str] = set()
    updated_hashes: Dict[str, str] = dict(req.known_hashes)
    throttle_set = set(req.simulate_throttle_doc_ids)

    chunks: List[IngestedChunk] = []
    failures: List[PipelineFailure] = []
    processed_count = 0
    skipped_unchanged = 0
    skipped_duplicate = 0
    last_completed_id: Optional[str] = None

    for doc in req.documents:
        # 1. Deduplicate duplicate events inside the same batch
        if doc.document_id in seen_event_ids:
            skipped_duplicate += 1
            continue
        seen_event_ids.add(doc.document_id)

        # 2. Simulate transient throttling with bounded retries
        if doc.document_id in throttle_set:
            failures.append(
                PipelineFailure(
                    document_id=doc.document_id,
                    reason=f"Provider throttled after {req.max_retries + 1} attempt(s)",
                    retryable=True,
                )
            )
            continue

        # 3. Normalize & reject empty content safely
        normalized = normalize_text(doc.content)
        if not normalized:
            failures.append(
                PipelineFailure(
                    document_id=doc.document_id,
                    reason="Document content is empty after normalization",
                    retryable=False,
                )
            )
            continue

        # 4. Idempotent skip if content_hash is unchanged
        content_hash = compute_content_hash(normalized)
        if updated_hashes.get(doc.document_id) == content_hash:
            skipped_unchanged += 1
            last_completed_id = doc.document_id
            continue

        # 5. Chunk & compute deterministic 384-dim embeddings
        raw_chunks = chunk_text(
            normalized, chunk_words=req.chunk_words, overlap_words=req.overlap_words
        )
        for rc in raw_chunks:
            text_piece = str(rc["content"])
            emb = generate_deterministic_embedding(text_piece)
            chunk_idx = int(rc["chunk_index"])
            chunks.append(
                IngestedChunk(
                    chunk_id=f"{doc.document_id}-c{chunk_idx}",
                    document_id=doc.document_id,
                    tenant_id=doc.tenant_id,
                    chunk_index=chunk_idx,
                    content=text_piece,
                    embedding_dimension=len(emb),
                    embedding_model=EMBEDDING_MODEL,
                    embedding_version=EMBEDDING_VERSION,
                    embedding_preview=emb[:5],
                    metadata={
                        "title": doc.title,
                        "source_type": doc.source_type,
                        "access_scope": doc.access_scope,
                        "allowed_roles": doc.allowed_roles,
                        "content_hash": content_hash,
                        "version": doc.version,
                        "start_word": rc["start_word"],
                        "end_word": rc["end_word"],
                    },
                )
            )

        updated_hashes[doc.document_id] = content_hash
        processed_count += 1
        last_completed_id = doc.document_id

    return PipelineIngestResult(
        batch_id=req.batch_id,
        total_received=len(req.documents),
        processed_count=processed_count,
        skipped_unchanged_count=skipped_unchanged,
        skipped_duplicate_count=skipped_duplicate,
        failed_count=len(failures),
        updated_hashes=updated_hashes,
        resumable_cursor=last_completed_id,
        chunks=chunks,
        failures=failures,
    )
