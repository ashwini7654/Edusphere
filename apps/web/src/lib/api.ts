import type {
  AiCitation,
  AiContextInfo,
  ApiMeta,
  Assessment,
  AssessmentAttemptSummary,
  Course,
} from "@/types/lms";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export const AI_PROVIDER_MODE =
  process.env.NEXT_PUBLIC_AI_PROVIDER ?? "mock";

/**
 * Sandbox-only scoring lookup used strictly when running against the local mock fallback.
 * In production, apps/api scores submissions server-side and NEVER exposes answer keys.
 */
const DEMO_ONLY_EXPECTED_ANSWERS: Record<string, string> = {
  q1: "b",
  q2: "a",
  q3: "b",
  sq1: "b",
  sq2: "a",
};

export interface ApiResult<T> {
  data: T;
  meta: ApiMeta;
}

function makeMeta(source: "demo-mock" | "api" = "demo-mock"): ApiMeta {
  return {
    dataSource: source,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Helper ready to wire to Express (`apps/api`) once backend endpoints exist.
 * Currently falls back transparently to deterministic sandbox data and tags responses.
 */
export async function fetchApiWithFallback<T>(
  path: string,
  fallback: () => T,
): Promise<ApiResult<T>> {
  const useLiveApi = process.env.NEXT_PUBLIC_USE_LIVE_API === "true";

  if (useLiveApi) {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      headers: { "Content-Type": "application/json" },
      credentials: "include",
    });
    if (!response.ok) {
      throw new Error(`API request failed (${response.status})`);
    }
    const data = (await response.json()) as T;
    return { data, meta: makeMeta("api") };
  }

  return { data: fallback(), meta: makeMeta("demo-mock") };
}

export function evaluateAssessmentAttemptDemo(
  assessment: Assessment,
  answers: Record<string, string>,
  attemptNumber: number,
): AssessmentAttemptSummary {
  const totalQuestions = assessment.questions.length;
  const answeredCount = assessment.questions.filter((q) =>
    Boolean(answers[q.id]),
  ).length;

  const correctCount = assessment.questions.reduce((acc, q) => {
    const expected = DEMO_ONLY_EXPECTED_ANSWERS[q.id];
    if (!expected) {
      // For newly authored demo assessments without backend keys, score based on completion.
      return answers[q.id] ? acc + 1 : acc;
    }
    return answers[q.id] === expected ? acc + 1 : acc;
  }, 0);

  const scorePercent =
    totalQuestions === 0 ? 0 : Math.round((correctCount / totalQuestions) * 100);

  return {
    id: `attempt-${assessment.id}-${attemptNumber}-${Date.now()}`,
    assessmentId: assessment.id,
    courseId: assessment.courseId,
    attemptNumber,
    submittedAt: new Date().toISOString(),
    answeredCount,
    totalQuestions,
    scorePercent,
    passed: scorePercent >= assessment.passingScorePercent,
    receiptId: `RCPT-DEMO-${attemptNumber}${String(Date.now()).slice(-4)}`,
  };
}

export function buildCitationsForContext(
  context: AiContextInfo,
  courses: Course[],
): AiCitation[] {
  const course = context.courseId
    ? courses.find((c) => c.id === context.courseId)
    : undefined;

  if (course && context.lessonId) {
    for (const topic of course.topics) {
      const lesson = topic.lessons.find((l) => l.id === context.lessonId);
      if (lesson) {
        return [
          {
            id: `cit-${lesson.id}-1`,
            courseTitle: course.title,
            lessonTitle: lesson.title,
            section: `${topic.title} · Key Takeaways`,
          },
          {
            id: `cit-${lesson.id}-2`,
            courseTitle: course.title,
            lessonTitle: lesson.title,
            section: `${topic.title} · Core Reading`,
          },
        ];
      }
    }
  }

  if (course) {
    return course.topics.slice(0, 2).map((topic, idx) => ({
      id: `cit-${course.id}-${idx}`,
      courseTitle: course.title,
      lessonTitle: topic.lessons[0]?.title ?? course.title,
      section: topic.title,
    }));
  }

  return [
    {
      id: "cit-global-1",
      courseTitle: "Cloud Architecture Foundations",
      lessonTitle: "Stateless Services & Horizontal Scaling",
      section: "Topic 1 · Core Architecture Principles",
    },
    {
      id: "cit-global-2",
      courseTitle: "Application Security & RBAC",
      lessonTitle: "Server-Side Policy Enforcement",
      section: "Topic 1 · Trust Boundaries & Authorization",
    },
  ];
}

export interface StreamAiOptions {
  prompt: string;
  context: AiContextInfo;
  courses: Course[];
  simulateOutage: boolean;
  signal: AbortSignal;
  onChunk: (partialText: string) => void;
  chunkDelayMs?: number;
}

export interface StreamAiResult {
  fullText: string;
  citations: AiCitation[];
}

function createAbortError(): Error {
  const err = new Error("Request cancelled by user.");
  err.name = "AbortError";
  return err;
}

function delay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(createAbortError());
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(createAbortError());
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function composeMockAiAnswer(prompt: string, context: AiContextInfo): string {
  const cleaned = prompt.trim();
  if (context.surface === "lesson" && context.lessonTitle) {
    return [
      `Based on "${context.lessonTitle}" (mock AI mode · AI_PROVIDER=mock):`,
      `To answer "${cleaned}", focus on separating trusted server responsibilities from UI affordances.`,
      `First, review the lesson takeaways and confirm how state transitions are validated before persistence.`,
      `Second, double-check failure handling so optional features degrade cleanly without blocking core learner progress.`,
    ].join(" ");
  }

  if (context.surface === "author") {
    return [
      `Course Author suggestion (mock AI mode · AI_PROVIDER=mock):`,
      `For "${cleaned}", consider pairing each new lesson with one measurable learning objective and a short rubric-aligned checkpoint.`,
      `Keep prerequisite chains shallow so learners can recover quickly without creating circular unlock dependencies.`,
    ].join(" ");
  }

  return [
    `EduSphere Study Guide (mock AI mode · AI_PROVIDER=mock):`,
    `Here is a structured starting point for "${cleaned}":`,
    `1) Confirm prerequisite lessons are complete in sequence.`,
    `2) Summarize key architecture trade-offs in your own words before attempting timed assessments.`,
    `3) Remember that this assistant is advisory only—grades, unlocks, and certificates are always verified by the API.`,
  ].join(" ");
}

/**
 * Progressive streaming-style simulation with AbortController support.
 * When AI_PROVIDER is configured to a real backend later, swap this body to SSE/fetch.
 */
export async function streamMockAiResponse({
  prompt,
  context,
  courses,
  simulateOutage,
  signal,
  onChunk,
  chunkDelayMs = 45,
}: StreamAiOptions): Promise<StreamAiResult> {
  if (signal.aborted) {
    throw createAbortError();
  }

  await delay(chunkDelayMs * 2, signal);

  if (simulateOutage) {
    throw new Error(
      "AI provider unavailable (simulated outage). Core LMS workflows remain fully operational.",
    );
  }

  const fullText = composeMockAiAnswer(prompt, context);
  const words = fullText.split(" ");
  const chunkSize = 4;
  let assembled = "";

  for (let i = 0; i < words.length; i += chunkSize) {
    if (signal.aborted) {
      throw createAbortError();
    }
    const piece = words.slice(i, i + chunkSize).join(" ");
    assembled = assembled ? `${assembled} ${piece}` : piece;
    onChunk(assembled);
    if (i + chunkSize < words.length) {
      await delay(chunkDelayMs, signal);
    }
  }

  return {
    fullText: assembled,
    citations: buildCitationsForContext(context, courses),
  };
}
