import crypto from "node:crypto";

export const EMBEDDING_DIMENSION = 384;
export const EMBEDDING_MODEL = "edusphere-hash-384";
export const EMBEDDING_VERSION = "v1";

/**
 * Deterministic local embedding generator (normalized 384-dim signed token-hash TF vector).
 * Produces reproducible vectors with zero external API keys for CI and local testing.
 */
export function generateDeterministicEmbedding(
  text: string,
  dimension = EMBEDDING_DIMENSION,
): number[] {
  const vec = new Array<number>(dimension).fill(0);
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]+/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  if (tokens.length === 0) {
    return vec;
  }

  // Count token frequencies for lightweight TF weighting
  const freqs = new Map<string, number>();
  for (const token of tokens) {
    freqs.set(token, (freqs.get(token) ?? 0) + 1);
  }

  for (const [token, count] of freqs.entries()) {
    const digest = crypto.createHash("sha256").update(token).digest();
    const bucketA = digest.readUInt16BE(0) % dimension;
    const bucketB = digest.readUInt16BE(2) % dimension;
    const signA = (digest[4] & 1) === 0 ? 1 : -1;
    const signB = (digest[5] & 1) === 0 ? 1 : -1;
    const weight = 1 + Math.log(count);

    vec[bucketA] += signA * weight;
    vec[bucketB] += signB * weight * 0.5;
  }

  // L2 normalize so dot product == cosine similarity
  let normSq = 0;
  for (let i = 0; i < dimension; i += 1) {
    normSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(normSq);
  if (norm > 0) {
    for (let i = 0; i < dimension; i += 1) {
      vec[i] = Number((vec[i] / norm).toFixed(6));
    }
  }

  return vec;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

/** Formats a numeric vector for PostgreSQL pgvector literal syntax: '[0.1,0.2,...]'. */
export function toPgVectorLiteral(vec: number[]): string {
  return `[${vec.join(",")}]`;
}
