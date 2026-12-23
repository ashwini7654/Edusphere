-- ============================================================================
-- Migration 002: AI-Ready Document Metadata, Embeddings & pgvector Retrieval
-- Strict tenant isolation, role/access scope filters, retention & soft delete
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS vector;

-- Document registry tracking provenance, ACL scope, retention, and content hash
CREATE TABLE IF NOT EXISTS ai_documents (
  id               TEXT PRIMARY KEY,
  tenant_id        TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  source_type      TEXT NOT NULL CHECK (source_type IN ('course', 'lesson', 'rubric', 'policy', 'handbook')),
  source_id        TEXT NOT NULL,
  course_id        TEXT REFERENCES courses(id) ON DELETE CASCADE,
  title            TEXT NOT NULL,
  access_scope     TEXT NOT NULL CHECK (access_scope IN ('public', 'enrolled', 'author_only', 'admin_only')),
  allowed_roles    TEXT[] NOT NULL DEFAULT '{learner,instructor,course_author,assessor,admin}',
  content_hash     TEXT NOT NULL,
  version          INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  retention_until  TIMESTAMPTZ,
  deleted_at       TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ai_documents_tenant_source UNIQUE (tenant_id, source_type, source_id)
);

CREATE INDEX IF NOT EXISTS idx_ai_documents_tenant_active
  ON ai_documents(tenant_id, access_scope, retention_until)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_ai_documents_allowed_roles
  ON ai_documents USING GIN (allowed_roles);

-- Embedded text chunks (384-dim normalized vectors match local deterministic embedder
-- and compact sentence-transformer models such as all-MiniLM-L6-v2).
CREATE TABLE IF NOT EXISTS ai_document_chunks (
  id                 TEXT PRIMARY KEY,
  document_id        TEXT NOT NULL REFERENCES ai_documents(id) ON DELETE CASCADE,
  tenant_id          TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  chunk_index        INTEGER NOT NULL CHECK (chunk_index >= 0),
  content            TEXT NOT NULL,
  embedding          vector(384) NOT NULL,
  embedding_model    TEXT NOT NULL DEFAULT 'edusphere-hash-384',
  embedding_version  TEXT NOT NULL DEFAULT 'v1',
  metadata           JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ai_chunks_doc_index UNIQUE (document_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS idx_ai_chunks_tenant_doc
  ON ai_document_chunks(tenant_id, document_id);

-- Vector similarity index (cosine distance).
-- Note: HNSW offers better recall/speed without requiring pre-populated training rows
-- (unlike IVFFlat, which works best once >=10k rows exist and lists = sqrt(rows)).
CREATE INDEX IF NOT EXISTS idx_ai_chunks_embedding_hnsw
  ON ai_document_chunks USING hnsw (embedding vector_cosine_ops);
