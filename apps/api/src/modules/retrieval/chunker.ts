import crypto from "node:crypto";

export interface TextChunk {
  chunkIndex: number;
  content: string;
  startWord: number;
  endWord: number;
}

export interface ChunkOptions {
  chunkWords?: number;
  overlapWords?: number;
}

export function computeContentHash(content: string): string {
  return crypto
    .createHash("sha256")
    .update(content.trim().replace(/\s+/g, " "))
    .digest("hex");
}

/**
 * Splits text into overlapping word windows so retrieval preserves context
 * across chunk boundaries.
 */
export function chunkText(
  text: string,
  options: ChunkOptions = {},
): TextChunk[] {
  const chunkWords = Math.max(10, options.chunkWords ?? 80);
  const overlapWords = Math.min(
    Math.max(0, options.overlapWords ?? 15),
    chunkWords - 1,
  );

  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return [];
  }

  const chunks: TextChunk[] = [];
  const step = chunkWords - overlapWords;
  let start = 0;
  let idx = 0;

  while (start < words.length) {
    const end = Math.min(start + chunkWords, words.length);
    chunks.push({
      chunkIndex: idx,
      content: words.slice(start, end).join(" "),
      startWord: start,
      endWord: end,
    });
    if (end >= words.length) break;
    start += step;
    idx += 1;
  }

  return chunks;
}
