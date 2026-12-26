import {
  API_ROLE_TO_LABEL,
  type AiCitation,
  type AiContextInfo,
  type ApiMeta,
  type ApiRole,
  type Assessment,
  type AssessmentAttemptSummary,
  type Course,
  type UserProfile,
  type UserRole,
} from "@/types/lms";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export const API_V1_URL = `${API_BASE_URL.replace(/\/$/, "")}/api/v1`;

export const USE_LIVE_API = process.env.NEXT_PUBLIC_USE_LIVE_API === "true";

export const AI_PROVIDER_MODE =
  process.env.NEXT_PUBLIC_AI_PROVIDER ?? "mock";

/** Local-only sandbox accounts matching apps/api seeds. */
export const LOCAL_DEMO_ACCOUNTS: Array<{
  role: UserRole;
  displayName: string;
  email: string;
  password: string;
}> = [
  {
    role: "Learner",
    displayName: "Maya Lin",
    email: "learner@edusphere.local",
    password: "EduLearner!2026",
  },
  {
    role: "Instructor",
    displayName: "Dr. Daniel Okafor",
    email: "instructor@edusphere.local",
    password: "EduInstructor!2026",
  },
  {
    role: "Course Author",
    displayName: "Priya Nair",
    email: "author@edusphere.local",
    password: "EduAuthor!2026",
  },
  {
    role: "Assessor",
    displayName: "Tomasz Nowak",
    email: "assessor@edusphere.local",
    password: "EduAssessor!2026",
  },
  {
    role: "Administrator",
    displayName: "Claire Bennett",
    email: "admin@edusphere.local",
    password: "EduAdmin!2026",
  },
];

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

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { accessToken?: string | null } = {},
): Promise<T> {
  const { accessToken, headers, ...rest } = options;
  const response = await fetch(`${API_V1_URL}${path}`, {
    ...rest,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...(headers ?? {}),
    },
  });

  const body = (await response.json().catch(() => ({}))) as {
    data?: T;
    error?: { code?: string; message?: string };
  };

  if (!response.ok) {
    throw new Error(body.error?.message ?? `Request failed (${response.status})`);
  }

  return (body.data ?? body) as T;
}

export async function fetchApiWithFallback<T>(
  path: string,
  fallback: () => T,
  accessToken?: string | null,
): Promise<ApiResult<T>> {
  if (USE_LIVE_API) {
    const data = await apiRequest<T>(path, { accessToken });
    return { data, meta: makeMeta("api") };
  }
  return { data: fallback(), meta: makeMeta("demo-mock") };
}

interface RawApiUser {
  id: string;
  email: string;
  displayName: string;
  role: ApiRole;
  bio?: string;
  timezone?: string;
  notificationPrefs?: UserProfile["notificationPrefs"];
}

function mapApiUser(raw: RawApiUser): UserProfile {
  return {
    id: raw.id,
    email: raw.email,
    displayName: raw.displayName,
    role: API_ROLE_TO_LABEL[raw.role] ?? "Learner",
    bio: raw.bio ?? "",
    timezone: raw.timezone ?? "UTC",
    notificationPrefs: raw.notificationPrefs ?? {
      deadlines: true,
      grades: true,
      certificates: true,
      announcements: false,
    },
  };
}

export async function loginWithApiOrMock(
  email: string,
  password: string,
): Promise<{ user: UserProfile; accessToken: string | null; source: "api" | "demo-mock" }> {
  if (USE_LIVE_API) {
    const data = await apiRequest<{ user: RawApiUser; accessToken: string }>(
      "/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ email, password }),
      },
    );
    return {
      user: mapApiUser(data.user),
      accessToken: data.accessToken,
      source: "api",
    };
  }

  const normalized = email.trim().toLowerCase();
  const matched = LOCAL_DEMO_ACCOUNTS.find((a) => a.email === normalized);
  if (!matched || matched.password !== password) {
    throw new Error("Invalid email or password. Use a demo account below or create a new account.");
  }

  return {
    user: {
      id: `demo-${matched.role.toLowerCase().replace(/\s+/g, "-")}`,
      email: matched.email,
      displayName: matched.displayName,
      role: matched.role,
      bio: `${matched.role} sandbox account`,
      timezone: "UTC",
      notificationPrefs: {
        deadlines: true,
        grades: true,
        certificates: true,
        announcements: false,
      },
    },
    accessToken: null,
    source: "demo-mock",
  };
}

export async function signupWithApiOrMock(input: {
  displayName: string;
  email: string;
  password: string;
  role?: Exclude<ApiRole, "admin">;
}): Promise<{ user: UserProfile; accessToken: string | null; source: "api" | "demo-mock" }> {
  const role: Exclude<ApiRole, "admin"> = input.role ?? "learner";
  if (USE_LIVE_API) {
    const data = await apiRequest<{ user: RawApiUser; accessToken: string }>(
      "/auth/signup",
      {
        method: "POST",
        body: JSON.stringify({ ...input, role }),
      },
    );
    return {
      user: mapApiUser(data.user),
      accessToken: data.accessToken,
      source: "api",
    };
  }

  return {
    user: {
      id: `${role}-${Date.now()}`,
      email: input.email.trim().toLowerCase(),
      displayName: input.displayName.trim(),
      role: API_ROLE_TO_LABEL[role] ?? "Learner",
      bio: "",
      timezone: "UTC",
      notificationPrefs: {
        deadlines: true,
        grades: true,
        certificates: true,
        announcements: false,
      },
    },
    accessToken: null,
    source: "demo-mock",
  };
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

/**
 * Progressive AI response helper: uses live `/api/v1/ai/assist` when
 * `NEXT_PUBLIC_USE_LIVE_API=true`, or falls back to deterministic mock streaming.
 */
export async function streamAiResponse(options: StreamAiOptions): Promise<StreamAiResult> {
  if (!USE_LIVE_API || options.simulateOutage) {
    return streamMockAiResponse(options);
  }

  const response = await apiRequest<{
    data: {
      answer: string;
      citations: AiCitation[];
    };
  }>("/ai/assist", {
    method: "POST",
    signal: options.signal,
    body: JSON.stringify({
      prompt: options.prompt,
      surface: options.context.surface,
      courseId: options.context.courseId,
      lessonId: options.context.lessonId,
    }),
  });

  const fullText = response.data.answer;
  const words = fullText.split(" ");
  let assembled = "";
  for (let i = 0; i < words.length; i += 4) {
    if (options.signal.aborted) throw createAbortError();
    const piece = words.slice(i, i + 4).join(" ");
    assembled = assembled ? `${assembled} ${piece}` : piece;
    options.onChunk(assembled);
    if (i + 4 < words.length) {
      await delay(options.chunkDelayMs ?? 25, options.signal);
    }
  }

  return {
    fullText: assembled,
    citations: response.data.citations,
  };
}
