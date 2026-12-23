import type { AppConfig } from "../../config/env";
import { serviceUnavailable } from "../../lib/errors";
import type { InMemoryStore } from "../../lib/store";
import { PROMPT_TEMPLATES } from "./prompts";
import { MockAiProvider, type AiProvider } from "./provider";
import {
  aiAssistResponseSchema,
  type AiAssistRequest,
  type AiAssistResponse,
  type AiCitationOutput,
} from "./schemas";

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
    this.provider = providerOverride ?? new MockAiProvider(config.aiModel);
  }

  getStatus() {
    return {
      enabled: this.config.aiEnabled,
      provider: this.provider.name,
      model: this.provider.model,
      timeoutMs: this.config.aiTimeoutMs,
      maxRetries: this.config.aiMaxRetries,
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
    meta: { requestId: string; userId?: string },
  ): Promise<AiAssistResponse> {
    if (!this.config.aiEnabled) {
      throw serviceUnavailable(
        "AI_DISABLED",
        "AI assistant is currently disabled. All core LMS workflows remain available.",
      );
    }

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
          userPrompt: template.renderUser(request.prompt, context.label),
          promptVersion: template.version,
          surface: request.surface,
          contextTitle: context.label,
          citations: context.citations,
          signal: controller.signal,
        });

        const validated = aiAssistResponseSchema.parse({
          ...raw,
          promptVersion: template.version,
        });

        // Metadata-only log: never log raw user prompts, PII, or secrets
        console.info(
          `[ai] requestId=${meta.requestId} surface=${request.surface} provider=${validated.provider} model=${validated.model} promptVersion=${template.version} attempt=${attempt} latencyMs=${Date.now() - startTime} status=ok`,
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
      `[ai] requestId=${meta.requestId} surface=${request.surface} provider=${this.provider.name} status=failed reason=${msg}`,
    );
    throw serviceUnavailable(
      "AI_PROVIDER_ERROR",
      "AI assistant is temporarily unavailable. Please retry shortly.",
    );
  }
}
