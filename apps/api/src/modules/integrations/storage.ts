import crypto from "node:crypto";
import { badRequest } from "../../lib/errors";

export const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/zip",
  "text/markdown",
  "text/plain",
  "image/png",
  "image/jpeg",
]);

export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export interface PresignUploadRequest {
  fileName: string;
  contentType: string;
  sizeBytes: number;
  purpose: "assignment_submission" | "course_asset";
}

export interface PresignUploadResult {
  objectKey: string;
  uploadUrl: string;
  downloadUrl: string;
  contentType: string;
  maxBytes: number;
  expiresAt: string;
  sandbox: true;
}

export class StorageSandboxAdapter {
  constructor(private readonly signingSecret: string) {}

  presign(userId: string, input: PresignUploadRequest): PresignUploadResult {
    if (!ALLOWED_MIME_TYPES.has(input.contentType)) {
      throw badRequest(
        "INVALID_FILE_TYPE",
        `Content type "${input.contentType}" is not allowed`,
        { allowedTypes: Array.from(ALLOWED_MIME_TYPES) },
      );
    }

    if (input.sizeBytes <= 0 || input.sizeBytes > MAX_FILE_SIZE_BYTES) {
      throw badRequest(
        "FILE_TOO_LARGE",
        `File size must be between 1 byte and ${MAX_FILE_SIZE_BYTES} bytes (25 MB)`,
      );
    }

    const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100);
    const objectKey = `${input.purpose}/${userId}/${crypto.randomUUID().slice(0, 8)}-${safeName}`;
    const expUnix = Math.floor(Date.now() / 1000) + 600;
    const sig = crypto
      .createHmac("sha256", this.signingSecret)
      .update(`${objectKey}:${input.contentType}:${expUnix}`)
      .digest("hex")
      .slice(0, 32);

    return {
      objectKey,
      uploadUrl: `https://sandbox-storage.edusphere.local/upload/${objectKey}?exp=${expUnix}&sig=${sig}`,
      downloadUrl: `https://sandbox-storage.edusphere.local/download/${objectKey}?exp=${expUnix}&sig=${sig}`,
      contentType: input.contentType,
      maxBytes: input.sizeBytes,
      expiresAt: new Date(expUnix * 1000).toISOString(),
      sandbox: true,
    };
  }
}
