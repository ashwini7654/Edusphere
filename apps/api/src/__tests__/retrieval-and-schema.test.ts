import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getMigrationsDir, listMigrationFiles } from "../db/migrate";
import { chunkText } from "../modules/retrieval/chunker";
import {
  cosineSimilarity,
  EMBEDDING_DIMENSION,
  generateDeterministicEmbedding,
  toPgVectorLiteral,
} from "../modules/retrieval/embedder";
import { InMemoryRetrievalStore } from "../modules/retrieval/service";

describe("SQL migrations sanity checks", () => {
  const dir = getMigrationsDir();

  it("includes ordered migrations for core LMS, pgvector, and synthetic seeds", () => {
    const files = listMigrationFiles(dir);
    expect(files).toEqual([
      "001_core_lms_schema.sql",
      "002_ai_embeddings_pgvector.sql",
      "003_seed_synthetic.sql",
    ]);
  });

  it("defines all core tables, UNIQUE guards, CHECK constraints, and pgvector extension", () => {
    const coreSql = fs.readFileSync(
      path.join(dir, "001_core_lms_schema.sql"),
      "utf8",
    );
    const expectedTables = [
      "tenants",
      "users",
      "refresh_tokens",
      "courses",
      "topics",
      "lessons",
      "lesson_prerequisites",
      "enrollments",
      "lesson_progress",
      "assessments",
      "assessment_versions",
      "assessment_questions",
      "assessment_attempts",
      "assignments",
      "assignment_submissions",
      "rubric_scores",
      "certificates",
      "notifications",
      "audit_events",
    ];
    for (const table of expectedTables) {
      expect(coreSql).toContain(`CREATE TABLE IF NOT EXISTS ${table}`);
    }
    expect(coreSql).toContain("UNIQUE (tenant_id, user_id, course_id)");
    expect(coreSql).toContain("UNIQUE (enrollment_id, lesson_id)");
    expect(coreSql).toContain("UNIQUE (assessment_id, user_id, attempt_number)");
    expect(coreSql).toContain("UNIQUE (user_id, course_id)");
    expect(coreSql).toContain("chk_no_self_prerequisite");
    expect(coreSql).toContain("chk_rubric_points_bounded");

    const aiSql = fs.readFileSync(
      path.join(dir, "002_ai_embeddings_pgvector.sql"),
      "utf8",
    );
    expect(aiSql).toContain("CREATE EXTENSION IF NOT EXISTS vector;");
    expect(aiSql).toContain("CREATE TABLE IF NOT EXISTS ai_documents");
    expect(aiSql).toContain("CREATE TABLE IF NOT EXISTS ai_document_chunks");
    expect(aiSql).toContain("vector(384)");
    expect(aiSql).toContain("retention_until");
    expect(aiSql).toContain("deleted_at");
    expect(aiSql).toContain("allowed_roles");
    expect(aiSql).toContain("USING hnsw (embedding vector_cosine_ops)");

    const seedSql = fs.readFileSync(
      path.join(dir, "003_seed_synthetic.sql"),
      "utf8",
    );
    expect(seedSql).toContain("ON CONFLICT");
    expect(seedSql).toContain("tenant-orion");
  });
});

describe("Chunking & deterministic 384-dim embeddings", () => {
  it("chunks overlapping word windows with provenance indexes", () => {
    const words = Array.from({ length: 120 }, (_, i) => `word${i}`).join(" ");
    const chunks = chunkText(words, { chunkWords: 50, overlapWords: 10 });
    expect(chunks.length).toBe(3);
    expect(chunks[0].chunkIndex).toBe(0);
    expect(chunks[1].startWord).toBe(40); // 50 - 10 overlap
    expect(chunks[2].endWord).toBe(120);
  });

  it("generates reproducible normalized 384-dim vectors and ranks related text higher", () => {
    const v1 = generateDeterministicEmbedding("stateless horizontal scaling redis");
    const v2 = generateDeterministicEmbedding("stateless horizontal scaling redis");
    const vRelated = generateDeterministicEmbedding("horizontal scaling stateless api");
    const vUnrelated = generateDeterministicEmbedding("banana chocolate pastry recipe");

    expect(v1.length).toBe(EMBEDDING_DIMENSION);
    expect(v1).toEqual(v2);
    expect(toPgVectorLiteral(v1)).toMatch(/^\[.*\]$/);
    expect(cosineSimilarity(v1, vRelated)).toBeGreaterThan(
      cosineSimilarity(v1, vUnrelated),
    );
  });
});

describe("Tenant- and role-aware retrieval security & re-indexing", () => {
  it("blocks cross-tenant leakage between Tenant A and Tenant B", () => {
    const store = new InMemoryRetrievalStore();
    store.indexDocument({
      tenantId: "tenant-a",
      sourceType: "lesson",
      sourceId: "l-a1",
      courseId: "c-a",
      title: "Tenant A Cloud Scaling",
      content: "Horizontal scaling uses stateless replicas behind a load balancer.",
      accessScope: "public",
      allowedRoles: ["learner", "instructor", "admin"],
    });
    store.indexDocument({
      tenantId: "tenant-b",
      sourceType: "lesson",
      sourceId: "l-b1",
      courseId: "c-b",
      title: "Tenant B Secret Scaling Playbook",
      content: "Horizontal scaling uses stateless replicas confidential tenant B notes.",
      accessScope: "public",
      allowedRoles: ["learner", "instructor", "admin"],
    });

    const resultsA = store.retrieveAuthorizedChunks({
      tenantId: "tenant-a",
      role: "learner",
      query: "horizontal scaling stateless replicas",
    });

    expect(resultsA.length).toBe(1);
    expect(resultsA[0].title).toBe("Tenant A Cloud Scaling");
    expect(resultsA.some((r) => r.content.includes("confidential tenant B"))).toBe(
      false,
    );
  });

  it("blocks unauthorized roles from author_only and admin_only chunks", () => {
    const store = new InMemoryRetrievalStore();
    store.indexDocument({
      tenantId: "tenant-orion",
      sourceType: "lesson",
      sourceId: "public-1",
      title: "Public Study Guide",
      content: "Assessment integrity protects learner trust and fair grading.",
      accessScope: "public",
      allowedRoles: ["learner", "instructor", "course_author", "assessor", "admin"],
    });
    store.indexDocument({
      tenantId: "tenant-orion",
      sourceType: "policy",
      sourceId: "author-1",
      title: "Internal Author Rubric Policy",
      content: "Assessment integrity rubric weights answer keys internal authoring.",
      accessScope: "author_only",
      allowedRoles: ["course_author", "instructor", "admin"],
    });
    store.indexDocument({
      tenantId: "tenant-orion",
      sourceType: "policy",
      sourceId: "admin-1",
      title: "Admin Incident Runbook",
      content: "Assessment integrity admin token revocation incident response.",
      accessScope: "admin_only",
      allowedRoles: ["admin"],
    });

    const learnerHits = store.retrieveAuthorizedChunks({
      tenantId: "tenant-orion",
      role: "learner",
      query: "assessment integrity",
    });
    expect(learnerHits.map((h) => h.title)).toEqual(["Public Study Guide"]);

    const authorHits = store.retrieveAuthorizedChunks({
      tenantId: "tenant-orion",
      role: "course_author",
      query: "assessment integrity",
    });
    expect(authorHits.map((h) => h.title)).toContain("Internal Author Rubric Policy");
    expect(authorHits.map((h) => h.title)).not.toContain("Admin Incident Runbook");

    const adminHits = store.retrieveAuthorizedChunks({
      tenantId: "tenant-orion",
      role: "admin",
      query: "assessment integrity",
    });
    expect(adminHits.length).toBe(3);
  });

  it("excludes soft-deleted and retention-expired documents from retrieval", () => {
    const store = new InMemoryRetrievalStore();
    const { document: activeDoc } = store.indexDocument({
      tenantId: "tenant-orion",
      sourceType: "lesson",
      sourceId: "active-1",
      title: "Active Lesson",
      content: "Redis queues process asynchronous grading jobs reliably.",
      accessScope: "public",
      allowedRoles: ["learner"],
      retentionUntil: "2030-01-01T00:00:00.000Z",
    });
    const { document: deletedDoc } = store.indexDocument({
      tenantId: "tenant-orion",
      sourceType: "lesson",
      sourceId: "deleted-1",
      title: "Revoked Lesson",
      content: "Redis queues revoked old content must never appear.",
      accessScope: "public",
      allowedRoles: ["learner"],
    });
    store.indexDocument({
      tenantId: "tenant-orion",
      sourceType: "lesson",
      sourceId: "expired-1",
      title: "Expired Retention Lesson",
      content: "Redis queues expired retention data must be excluded.",
      accessScope: "public",
      allowedRoles: ["learner"],
      retentionUntil: "2020-01-01T00:00:00.000Z",
    });

    store.softDeleteDocument(deletedDoc.id);

    const hits = store.retrieveAuthorizedChunks({
      tenantId: "tenant-orion",
      role: "learner",
      query: "redis queues asynchronous grading",
      now: new Date("2026-12-23T00:00:00.000Z"),
    });

    expect(hits.length).toBe(1);
    expect(hits[0].documentId).toBe(activeDoc.id);
  });

  it("re-indexes idempotently only when source content hash changes", () => {
    const store = new InMemoryRetrievalStore();
    const first = store.indexDocument({
      tenantId: "tenant-orion",
      sourceType: "lesson",
      sourceId: "cld-l1",
      title: "Stateless APIs",
      content: "Version one describes horizontal scaling basics.",
      accessScope: "public",
      allowedRoles: ["learner"],
    });
    expect(first.reindexed).toBe(true);
    expect(first.document.version).toBe(1);

    // Same content -> no re-index
    const same = store.indexDocument({
      tenantId: "tenant-orion",
      sourceType: "lesson",
      sourceId: "cld-l1",
      title: "Stateless APIs",
      content: "Version one describes horizontal scaling basics.",
      accessScope: "public",
      allowedRoles: ["learner"],
    });
    expect(same.reindexed).toBe(false);
    expect(same.document.version).toBe(1);

    // Updated content -> version bumps and old chunk is replaced
    const updated = store.indexDocument({
      tenantId: "tenant-orion",
      sourceType: "lesson",
      sourceId: "cld-l1",
      title: "Stateless APIs",
      content: "Version two introduces expand-and-contract migrations and circuit breakers.",
      accessScope: "public",
      allowedRoles: ["learner"],
    });
    expect(updated.reindexed).toBe(true);
    expect(updated.document.version).toBe(2);

    const hits = store.retrieveAuthorizedChunks({
      tenantId: "tenant-orion",
      role: "learner",
      query: "expand-and-contract circuit breakers",
    });
    expect(hits[0].content).toContain("Version two");
    expect(hits.some((h) => h.content.includes("Version one"))).toBe(false);
  });
});
