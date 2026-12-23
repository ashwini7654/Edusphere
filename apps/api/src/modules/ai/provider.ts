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
