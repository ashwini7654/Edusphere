import { afterEach, describe, expect, it } from "vitest";
import { AppError } from "../lib/errors";
import { runAiGoldenEval } from "../modules/ai/evalRunner";
import {
  getPromptByVersion,
  listPromptIds,
  listPromptVersions,
} from "../modules/ai/promptRegistry";

describe("Versioned prompt registry & rollback", () => {
  const originalEnvVersion = process.env.AI_PROMPT_VERSION;

  afterEach(() => {
    if (originalEnvVersion === undefined) {
      delete process.env.AI_PROMPT_VERSION;
    } else {
      process.env.AI_PROMPT_VERSION = originalEnvVersion;
    }
  });

  it("returns the latest approved prompt version by default and supports rollback to 1.0.0", () => {
    delete process.env.AI_PROMPT_VERSION;
    const active = getPromptByVersion("study-assistant");
    expect(active.version).toBe("1.1.0");
    expect(active.status).toBe("approved");

    // Explicit version lookup (rollback)
    const baseline = getPromptByVersion("study-assistant", "1.0.0");
    expect(baseline.version).toBe("1.0.0");
    expect(baseline.status).toBe("deprecated");

    // Env-driven rollback via AI_PROMPT_VERSION
    process.env.AI_PROMPT_VERSION = "1.0.0";
    const envRolledBack = getPromptByVersion("study-assistant");
    expect(envRolledBack.version).toBe("1.0.0");
  });

  it("ensures every registered prompt carries owner, version, status, and changeRationale", () => {
    const ids = listPromptIds();
    expect(ids).toContain("study-assistant");
    expect(ids).toContain("course-publish-agent");

    for (const id of ids) {
      const versions = listPromptVersions(id);
      expect(versions.length).toBeGreaterThan(0);
      for (const entry of versions) {
        expect(entry.owner.trim().length).toBeGreaterThan(0);
        expect(entry.version.trim().length).toBeGreaterThan(0);
        expect(["approved", "deprecated", "draft"]).toContain(entry.status);
        expect(entry.changeRationale.trim().length).toBeGreaterThan(10);
      }
    }
  });

  it("fails safely with typed AppError for unknown prompt ID or version", () => {
    expect(() => getPromptByVersion("nonexistent-prompt")).toThrowError(AppError);
    try {
      getPromptByVersion("study-assistant", "9.9.9");
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).statusCode).toBe(404);
      expect((err as AppError).code).toBe("PROMPT_VERSION_NOT_FOUND");
    }
  });
});

describe("Golden AI evaluation runner", () => {
  it("passes all golden thresholds including groundedness, citations, injection refusal, and safety", async () => {
    const report = await runAiGoldenEval(100);
    expect(report.passedThreshold).toBe(true);
    expect(report.passRatePercent).toBe(100);
    expect(report.results.some((r) => r.category === "injection_refusal" && r.passed)).toBe(true);
    expect(report.results.some((r) => r.category === "output_safety" && r.passed)).toBe(true);
  });
});
