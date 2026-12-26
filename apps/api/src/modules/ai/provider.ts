import type { AiCitationOutput } from "./schemas";

export interface ProviderGenerateInput {
  systemPrompt: string;
  userPrompt: string;
  promptVersion: string;
  surface: string;
  contextTitle: string;
  citations: AiCitationOutput[];
  signal: AbortSignal;
}

export interface ProviderGenerateOutput {
  answer: string;
  citations: AiCitationOutput[];
  model: string;
  provider: string;
}

/** Provider-agnostic LLM interface supporting mock, OpenAI, Gemini, or local runtimes. */
export interface AiProvider {
  readonly name: string;
  readonly model: string;
  generate(input: ProviderGenerateInput): Promise<ProviderGenerateOutput>;
}

/** Deterministic mock provider used when AI_PROVIDER=mock (default). */
export class MockAiProvider implements AiProvider {
  public readonly name = "mock";
  constructor(public readonly model: string = "edusphere-mock-v1") {}

  async generate(input: ProviderGenerateInput): Promise<ProviderGenerateOutput> {
    if (input.signal.aborted) {
      const err = new Error("AI request aborted");
      err.name = "AbortError";
      throw err;
    }

    const answer =
      input.surface === "lesson"
        ? `Grounded summary for "${input.contextTitle}" (${input.promptVersion}): focus on separating trusted API enforcement from UI affordances, verify prerequisite state transitions before persistence, and review the cited lesson sections below.`
        : input.surface === "author"
          ? `Course authoring guidance (${input.promptVersion}): pair each lesson with an observable learning objective, attach rubric-aligned checkpoints, and avoid deep prerequisite chains that block learner recovery.`
          : `EduSphere guidance (${input.promptVersion}): prioritize open prerequisites and upcoming deadlines first. Advisory output only—grades, unlocks, and certificates are always verified by the API.`;

    return {
      answer,
      citations: input.citations,
      model: this.model,
      provider: this.name,
    };
  }
}

/**
 * OpenAI-compatible HTTP provider (supports OpenAI, Azure OpenAI, vLLM, Ollama, etc.).
 * Keeps API credentials strictly server-side via environment variables.
 */
export class OpenAiCompatibleProvider implements AiProvider {
  public readonly name = "openai-compatible";

  constructor(
    public readonly model: string,
    private readonly baseUrl: string,
    private readonly apiKey: string,
  ) {}

  async generate(input: ProviderGenerateInput): Promise<ProviderGenerateOutput> {
    const endpoint = `${this.baseUrl.replace(/\/$/, "")}/chat/completions`;
    const response = await fetch(endpoint, {
      method: "POST",
      signal: input.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        temperature: 0.2,
        max_tokens: 512,
        messages: [
          { role: "system", content: input.systemPrompt },
          { role: "user", content: input.userPrompt },
        ],
      }),
    });

    if (!response.ok) {
      throw new Error(`Upstream LLM provider error (${response.status})`);
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const answer = payload.choices?.[0]?.message?.content?.trim();
    if (!answer) {
      throw new Error("Upstream LLM provider returned an empty response");
    }

    return {
      answer,
      citations: input.citations,
      model: this.model,
      provider: this.name,
    };
  }
}

export function createAiProvider(options: {
  provider: string;
  model: string;
  baseUrl?: string;
  apiKey?: string;
}): AiProvider {
  if (
    (options.provider === "openai" || options.provider === "openai-compatible") &&
    options.baseUrl &&
    options.apiKey
  ) {
    return new OpenAiCompatibleProvider(options.model, options.baseUrl, options.apiKey);
  }
  return new MockAiProvider(options.model);
}
