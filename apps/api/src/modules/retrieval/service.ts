import crypto from "node:crypto";
import type { Pool } from "pg";
import type { Role } from "../../types/domain";
import { chunkText, computeContentHash, type ChunkOptions } from "./chunker";
import {
  cosineSimilarity,
  EMBEDDING_MODEL,
  EMBEDDING_VERSION,
  generateDeterministicEmbedding,
  toPgVectorLiteral,
} from "./embedder";

export type AccessScope = "public" | "enrolled" | "author_only" | "admin_only";
export type DocumentSourceType = "course" | "lesson" | "rubric" | "policy" | "handbook";

export interface IndexDocumentInput {
  id?: string;
  tenantId: string;
  sourceType: DocumentSourceType;
  sourceId: string;
  courseId?: string | null;
  title: string;
  content: string;
  accessScope: AccessScope;
  allowedRoles: Role[];
  retentionUntil?: string | null;
  metadata?: Record<string, unknown>;
  chunkOptions?: ChunkOptions;
}

export interface AiDocumentRecord {
  id: string;
  tenantId: string;
  sourceType: DocumentSourceType;
  sourceId: string;
  courseId: string | null;
  title: string;
  accessScope: AccessScope;
  allowedRoles: Role[];
  contentHash: string;
  version: number;
  retentionUntil: string | null;
  deletedAt: string | null;
  updatedAt: string;
}

export interface AiChunkRecord {
  id: string;
  documentId: string;
  tenantId: string;
  chunkIndex: number;
  content: string;
  embedding: number[];
  embeddingModel: string;
  embeddingVersion: string;
  metadata: Record<string, unknown>;
}

export interface RetrieveQuery {
  tenantId: string;
  role: Role;
  query: string;
  enrolledCourseIds?: string[];
  topK?: number;
  now?: Date;
}

export interface RetrievedChunk {
  chunkId: string;
  documentId: string;
  title: string;
  sourceType: DocumentSourceType;
  sourceId: string;
  accessScope: AccessScope;
  content: string;
  score: number;
  metadata: Record<string, unknown>;
}

function isScopePermitted(
  doc: AiDocumentRecord,
  role: Role,
  enrolledCourseIds?: string[],
): boolean {
  if (!doc.allowedRoles.includes(role)) {
    return false;
  }
  if (doc.accessScope === "admin_only" && role !== "admin") {
    return false;
  }
  if (
    doc.accessScope === "author_only" &&
    !["course_author", "instructor", "admin"].includes(role)
  ) {
    return false;
  }
  if (
    doc.accessScope === "enrolled" &&
    role === "learner" &&
    doc.courseId &&
    enrolledCourseIds &&
    !enrolledCourseIds.includes(doc.courseId)
  ) {
    return false;
  }
  return true;
}

/**
 * In-memory tenant- & role-aware retrieval adapter for unit tests and no-Docker local runs.
 */
export class InMemoryRetrievalStore {
  private docs: Map<string, AiDocumentRecord> = new Map();
  private chunks: AiChunkRecord[] = [];

  private findBySource(
    tenantId: string,
    sourceType: DocumentSourceType,
    sourceId: string,
  ): AiDocumentRecord | undefined {
    for (const d of this.docs.values()) {
      if (
        d.tenantId === tenantId &&
        d.sourceType === sourceType &&
        d.sourceId === sourceId
      ) {
        return d;
      }
    }
    return undefined;
  }

  /**
   * Idempotently indexes or re-indexes a document when its content hash changes.
   */
  indexDocument(input: IndexDocumentInput): {
    document: AiDocumentRecord;
    reindexed: boolean;
    chunkCount: number;
  } {
    const contentHash = computeContentHash(input.content);
    const existing = this.findBySource(
      input.tenantId,
      input.sourceType,
      input.sourceId,
    );

    if (
      existing &&
      existing.contentHash === contentHash &&
      existing.deletedAt === null
    ) {
      const existingChunkCount = this.chunks.filter(
        (c) => c.documentId === existing.id,
      ).length;
      return { document: existing, reindexed: false, chunkCount: existingChunkCount };
    }

    const now = new Date().toISOString();
    const docId = existing?.id ?? input.id ?? `doc-${crypto.randomUUID().slice(0, 8)}`;
    const document: AiDocumentRecord = {
      id: docId,
      tenantId: input.tenantId,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      courseId: input.courseId ?? null,
      title: input.title,
      accessScope: input.accessScope,
      allowedRoles: [...input.allowedRoles],
      contentHash,
      version: existing ? existing.version + 1 : 1,
      retentionUntil: input.retentionUntil ?? null,
      deletedAt: null,
      updatedAt: now,
    };

    this.docs.set(docId, document);
    // Replace previous chunks atomically on re-index
    this.chunks = this.chunks.filter((c) => c.documentId !== docId);

    const textChunks = chunkText(input.content, input.chunkOptions);
    for (const tc of textChunks) {
      this.chunks.push({
        id: `${docId}-c${tc.chunkIndex}`,
        documentId: docId,
        tenantId: input.tenantId,
        chunkIndex: tc.chunkIndex,
        content: tc.content,
        embedding: generateDeterministicEmbedding(tc.content),
        embeddingModel: EMBEDDING_MODEL,
        embeddingVersion: EMBEDDING_VERSION,
        metadata: {
          title: input.title,
          startWord: tc.startWord,
          endWord: tc.endWord,
          ...(input.metadata ?? {}),
        },
      });
    }

    return { document, reindexed: true, chunkCount: textChunks.length };
  }

  softDeleteDocument(documentId: string): boolean {
    const doc = this.docs.get(documentId);
    if (!doc) return false;
    doc.deletedAt = new Date().toISOString();
    return true;
  }

  /**
   * Tenant- and role-aware similarity search.
   * Strictly filters tenant_id, access_scope/allowed_roles, deleted_at, and retention_until.
   */
  retrieveAuthorizedChunks(params: RetrieveQuery): RetrievedChunk[] {
    const topK = params.topK ?? 5;
    const nowMs = (params.now ?? new Date()).getTime();
    const queryVec = generateDeterministicEmbedding(params.query);

    const scored: RetrievedChunk[] = [];
    for (const chunk of this.chunks) {
      if (chunk.tenantId !== params.tenantId) continue;
      const doc = this.docs.get(chunk.documentId);
      if (!doc || doc.tenantId !== params.tenantId) continue;
      if (doc.deletedAt !== null) continue;
      if (doc.retentionUntil && Date.parse(doc.retentionUntil) < nowMs) continue;
      if (!isScopePermitted(doc, params.role, params.enrolledCourseIds)) continue;

      scored.push({
        chunkId: chunk.id,
        documentId: doc.id,
        title: doc.title,
        sourceType: doc.sourceType,
        sourceId: doc.sourceId,
        accessScope: doc.accessScope,
        content: chunk.content,
        score: Number(cosineSimilarity(queryVec, chunk.embedding).toFixed(4)),
        metadata: chunk.metadata,
      });
    }

    return scored.sort((a, b) => b.score - a.score).slice(0, topK);
  }
}

/**
 * PostgreSQL + pgvector retrieval helper mirroring the exact same ACL filters.
 */
export async function retrieveAuthorizedChunksPg(
  pool: Pool,
  params: RetrieveQuery,
): Promise<RetrievedChunk[]> {
  const topK = params.topK ?? 5;
  const vectorLiteral = toPgVectorLiteral(
    generateDeterministicEmbedding(params.query),
  );

  const result = await pool.query<{
    chunk_id: string;
    document_id: string;
    title: string;
    source_type: DocumentSourceType;
    source_id: string;
    access_scope: AccessScope;
    content: string;
    score: number;
    metadata: Record<string, unknown>;
  }>(
    `
      SELECT
        c.id AS chunk_id,
        d.id AS document_id,
        d.title,
        d.source_type,
        d.source_id,
        d.access_scope,
        c.content,
        1 - (c.embedding <=> $1::vector) AS score,
        c.metadata
      FROM ai_document_chunks c
      INNER JOIN ai_documents d ON d.id = c.document_id
      WHERE d.tenant_id = $2
        AND c.tenant_id = $2
        AND d.deleted_at IS NULL
        AND (d.retention_until IS NULL OR d.retention_until > NOW())
        AND $3 = ANY(d.allowed_roles)
      ORDER BY c.embedding <=> $1::vector ASC
      LIMIT $4
    `,
    [vectorLiteral, params.tenantId, params.role, topK],
  );

  return result.rows.map((r) => ({
    chunkId: r.chunk_id,
    documentId: r.document_id,
    title: r.title,
    sourceType: r.source_type,
    sourceId: r.source_id,
    accessScope: r.access_scope,
    content: r.content,
    score: Number(Number(r.score).toFixed(4)),
    metadata: r.metadata,
  }));
}
