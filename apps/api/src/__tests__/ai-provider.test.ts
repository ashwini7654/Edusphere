import { describe, expect, it, vi } from "vitest";
import { MockAiProvider, OpenAiCompatibleProvider, createAiProvider } from "../modules/ai/provider";

describe("AI Provider Factory & OpenAiCompatibleProvider", () => {
  it("defaults to MockAiProvider when AI_PROVIDER=mock or credentials are absent", () => {
    const p1 = createAiProvider({ provider: "mock", model: "edusphere-mock-v1" });
    const p2 = createAiProvider({ provider: "openai", model: "gpt-4o-mini" });
    expect(p1).toBeInstanceOf(MockAiProvider);
    expect(p2).toBeInstanceOf(MockAiProvider);
  });

  it("uses OpenAiCompatibleProvider when configured and parses chat completion response", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: "Verified grounded response." } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const provider = createAiProvider({
      provider: "openai-compatible",
      model: "gpt-4o-mini",
      baseUrl: "https://api.example.com/v1",
      apiKey: "test-key",
    });

    expect(provider).toBeInstanceOf(OpenAiCompatibleProvider);
    const controller = new AbortController();
    const out = await provider.generate({
      systemPrompt: "You are an LMS assistant.",
      userPrompt: "Explain prerequisites.",
      promptVersion: "1.1.0",
      surface: "lesson",
      contextTitle: "Lesson 1",
      citations: [],
      signal: controller.signal,
    });

    expect(out.provider).toBe("openai-compatible");
    expect(out.answer).toBe("Verified grounded response.");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    fetchSpy.mockRestore();
  });
});
