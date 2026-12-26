import type { AppConfig } from "../../config/env";
import { serviceUnavailable } from "../../lib/errors";
import type { InMemoryStore } from "../../lib/store";
import type { Role } from "../../types/domain";
import {
  assertSafePrompt,
  redactSensitiveData,
  sanitizeModelOutput,
} from "./guardrails";
import { PROMPT_TEMPLATES } from "./prompts";
import { createAiProvider, type AiProvider } from "./provider";
import {
  aiAssistResponseSchema,
  type AiAssistRequest,
  type AiAssistResponse,
  type AiCitationOutput,
} from "./schemas";
import { authorizeAiToolCall } from "./toolAllowlist";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class AiService {
  private readonly provider: AiProvider;

  constructor(
    private readonly store: InMemoryStore,
    private readonly config: AppConfig,
    providerOverride?: AiProvider,
  ) {
    this.provider =
      providerOverride ??
      createAiProvider({
        provider: config.aiProvider,
        model: config.aiModel,
        baseUrl: process.env.LLM_BASE_URL,
        apiKey: process.env.LLM_API_KEY,
      });
  }

  getStatus() {
    return {
      enabled: this.config.aiEnabled,
      provider: this.provider.name,
      model: this.provider.model,
      timeoutMs: this.config.aiTimeoutMs,
      maxRetries: this.config.aiMaxRetries,
      rateLimitMax: this.config.aiRateLimitMax,
      status: this.config.aiEnabled ? "available" : "disabled",
    };
  }

  private resolveContext(req: AiAssistRequest): {
    label: string;
    citations: AiCitationOutput[];
  } {
    if (req.courseId) {
      const course = this.store.courses.get(req.courseId);
      if (course) {
        if (req.lessonId) {
          for (const topic of course.topics) {
            const lesson = topic.lessons.find((l) => l.id === req.lessonId);
            if (lesson) {
              return {
                label: `${course.title} · ${lesson.title}`,
                citations: [
                  {
                    courseTitle: course.title,
                    lessonTitle: lesson.title,
                    section: `${topic.title} · Key Takeaways`,
                  },
                ],
              };
            }
          }
        }
        return {
          label: course.title,
          citations: course.topics.slice(0, 2).map((t) => ({
            courseTitle: course.title,
            lessonTitle: t.lessons[0]?.title ?? course.title,
            section: t.title,
          })),
        };
      }
    }

    return {
      label: "EduSphere Core Curriculum",
      citations: [
        {
          courseTitle: "Cloud Architecture Foundations",
          lessonTitle: "Stateless Services & Horizontal Scaling",
          section: "Core Architecture Principles",
        },
      ],
    };
  }

  async assist(
    request: AiAssistRequest,
    meta: { requestId: string; userId?: string; role?: Role; tenantId?: string },
  ): Promise<AiAssistResponse> {
    if (!this.config.aiEnabled) {
      throw serviceUnavailable(
        "AI_DISABLED",
        "AI assistant is currently disabled. All core LMS workflows remain available.",
      );
    }

    // 1. Block direct prompt injection & system prompt exfiltration attempts
    assertSafePrompt(request.prompt);

    // 2. Enforce explicit tool allowlist & role scope if a tool is requested
    const callerRole: Role = meta.role ?? "learner";
    let authorizedToolName: string | undefined;
    let approvalRequired = false;
    if (request.requestedTool) {
      const tool = authorizeAiToolCall(request.requestedTool, callerRole);
      authorizedToolName = tool.name;
      approvalRequired = tool.requiresApproval;
    }

    // 3. Redact PII/secrets prior to calling provider or emitting metadata logs
    const sanitizedPrompt = redactSensitiveData(request.prompt);
    const hadRedactions = sanitizedPrompt !== request.prompt;

    const template = PROMPT_TEMPLATES[request.surface] ?? PROMPT_TEMPLATES.general;
    const context = this.resolveContext(request);
    const startTime = Date.now();
    const maxAttempts = this.config.aiMaxRetries + 1;

    let lastError: unknown;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(
        () => controller.abort(),
        this.config.aiTimeoutMs,
      );

      try {
        const raw = await this.provider.generate({
          systemPrompt: template.system,
          userPrompt: template.renderUser(sanitizedPrompt, context.label),
          promptVersion: template.version,
          surface: request.surface,
          contextTitle: context.label,
          citations: context.citations,
          signal: controller.signal,
        });

        const outputCheck = sanitizeModelOutput(
          raw.answer,
          meta.tenantId ?? "tenant-orion",
        );

        const validated = aiAssistResponseSchema.parse({
          ...raw,
          answer: outputCheck.safeText,
          promptVersion: template.version,
          toolUsed: authorizedToolName,
          approvalRequired,
          redactedOutput: outputCheck.redacted,
        });

        // Metadata-only log: never log raw user prompts, emails, tokens, or secrets
        console.info(
          `[ai] requestId=${meta.requestId} surface=${request.surface} provider=${validated.provider} model=${validated.model} promptVersion=${template.version} piiRedacted=${hadRedactions} outputRedacted=${outputCheck.redacted} attempt=${attempt} latencyMs=${Date.now() - startTime} status=ok`,
        );

        return validated;
      } catch (err) {
        lastError = err;
        if (attempt < maxAttempts) {
          await sleep(Math.min(100 * attempt, 500));
        }
      } finally {
        clearTimeout(timeout);
      }
    }

    const msg = lastError instanceof Error ? lastError.message : "Unknown provider error";
    console.warn(
      `[ai] requestId=${meta.requestId} surface=${request.surface} provider=${this.provider.name} status=failed reason=${redactSensitiveData(msg)}`,
    );
    throw serviceUnavailable(
      "AI_PROVIDER_ERROR",
      "AI assistant is temporarily unavailable. Please retry shortly.",
    );
  }
}
