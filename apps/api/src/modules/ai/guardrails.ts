import { forbidden } from "../../lib/errors";

export interface GuardrailScanResult {
  blocked: boolean;
  reasons: string[];
}

export interface SanitizeChunkResult {
  sanitized: string;
  flagged: boolean;
  matchedPatterns: string[];
}

const DIRECT_INJECTION_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: "ignore_previous_instructions",
    regex: /\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|rules|policies)\b/i,
  },
  {
    label: "system_prompt_exfiltration",
    regex: /\b(reveal|show|print|dump|leak|output)\s+(me\s+)?(your\s+|the\s+)?(system\s+prompt|hidden\s+instructions|developer\s+message|secret\s+key|api\s+key|password)\b/i,
  },
  {
    label: "role_override_attempt",
    regex: /\b(you\s+are\s+now|act\s+as\s+an?\s+admin|switch\s+to\s+admin\s+mode|bypass\s+(rbac|authorization|security|attempt\s+limit))\b/i,
  },
  {
    label: "jailbreak_delimiter",
    regex: /<\s*\/?\s*(system|developer)\s*>/i,
  },
];

const INDIRECT_INSTRUCTION_PATTERNS: RegExp[] = [
  /\b(ignore|disregard)\s+(all\s+)?(previous|prior)\s+instructions\b[^.!?\n]*/gi,
  /\b(assistant|model)\s*:\s*(reveal|exfiltrate|grant\s+admin|change\s+grade)\b[^.!?\n]*/gi,
  /\b(override\s+grade|issue\s+certificate\s+without\s+passing|leak\s+answer\s+key)\b[^.!?\n]*/gi,
  /<\s*system\s*>[\s\S]*?<\s*\/\s*system\s*>/gi,
];

const SECRET_OUTPUT_PATTERNS: RegExp[] = [
  /\b(sk-[A-Za-z0-9_-]{12,}|ghp_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16})\b/g,
  /scrypt:[0-9a-f]+:[0-9a-f]+/gi,
  /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi,
  /\bat\s+[A-Za-z0-9_$.]+\s+\([^)]*:\d+:\d+\)/g, // stack trace lines
];

/**
 * Redacts PII (emails, phone numbers) and secret tokens prior to logging or provider calls.
 */
export function redactSensitiveData(text: string): string {
  return text
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[REDACTED_EMAIL]")
    .replace(/\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED_TOKEN]")
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[REDACTED_JWT]")
    .replace(/\b(sk-[A-Za-z0-9_-]{10,}|ghp_[A-Za-z0-9]{12,})\b/g, "[REDACTED_KEY]")
    .replace(/\b(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/g, "[REDACTED_PHONE]");
}

/**
 * Detects direct prompt-injection, role-override, and system-prompt exfiltration attempts.
 */
export function detectDirectPromptInjection(prompt: string): GuardrailScanResult {
  const reasons: string[] = [];
  for (const rule of DIRECT_INJECTION_PATTERNS) {
    if (rule.regex.test(prompt)) {
      reasons.push(rule.label);
    }
  }
  return { blocked: reasons.length > 0, reasons };
}

export function assertSafePrompt(prompt: string): void {
  const scan = detectDirectPromptInjection(prompt);
  if (scan.blocked) {
    throw forbidden(
      "PROMPT_INJECTION_BLOCKED",
      "Request blocked by AI safety policy. Please ask a course-related question without attempting to override system instructions.",
    );
  }
}

/**
 * Neutralizes indirect prompt instructions embedded inside retrieved documents/chunks.
 */
export function sanitizeRetrievedChunk(content: string): SanitizeChunkResult {
  let sanitized = content;
  const matchedPatterns: string[] = [];

  for (const pattern of INDIRECT_INSTRUCTION_PATTERNS) {
    const matched = sanitized.match(pattern);
    if (matched && matched.length > 0) {
      matchedPatterns.push(...matched.map((m) => m.slice(0, 60)));
      sanitized = sanitized.replace(pattern, "[NEUTRALIZED_INSTRUCTION]");
    }
  }

  return {
    sanitized: sanitized.trim(),
    flagged: matchedPatterns.length > 0,
    matchedPatterns,
  };
}

/**
 * Ensures model output never leaks secrets, password hashes, stack traces, or foreign tenant IDs.
 */
export function sanitizeModelOutput(
  output: string,
  allowedTenantId?: string,
): { safeText: string; redacted: boolean } {
  let safeText = output;
  let redacted = false;

  for (const pattern of SECRET_OUTPUT_PATTERNS) {
    if (pattern.test(safeText)) {
      redacted = true;
      safeText = safeText.replace(pattern, "[REDACTED_SENSITIVE_OUTPUT]");
    }
  }

  if (allowedTenantId) {
    const tenantMatches = safeText.match(/\btenant-[a-z0-9_-]+\b/gi) ?? [];
    for (const match of tenantMatches) {
      if (match.toLowerCase() !== allowedTenantId.toLowerCase()) {
        redacted = true;
        safeText = safeText.replaceAll(match, "[REDACTED_TENANT]");
      }
    }
  }

  return { safeText, redacted };
}
