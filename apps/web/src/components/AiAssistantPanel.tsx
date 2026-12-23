"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  BookOpen,
  Check,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  WifiOff,
  X,
} from "lucide-react";
import { AI_PROVIDER_MODE, streamMockAiResponse } from "@/lib/api";
import { aiCorrectionSchema } from "@/lib/validation";
import type { AiContextInfo, AiFeedbackRating, AiMessage, Course } from "@/types/lms";

export interface AiAssistantPanelProps {
  open: boolean;
  onClose: () => void;
  context: AiContextInfo;
  courses: Course[];
  aiEnabled: boolean;
  onToggleAiEnabled: (enabled: boolean) => void;
  simulateOutage: boolean;
  onToggleSimulateOutage: (outage: boolean) => void;
  chunkDelayMs?: number;
}

const STARTER_PROMPTS: Record<AiContextInfo["surface"], string[]> = {
  dashboard: [
    "Summarize what I should study next this week",
    "How do prerequisites affect my course progress?",
  ],
  lesson: [
    "Explain the key takeaways from this lesson",
    "Give me a quick self-check question",
  ],
  author: [
    "Suggest a rubric-aligned checkpoint for this course",
    "How should I structure prerequisite lessons safely?",
  ],
  catalog: [
    "Which course should I start with as a beginner?",
    "Compare the security and cloud tracks",
  ],
  general: [
    "How does EduSphere keep assessments tamper-resistant?",
    "What happens if the AI assistant goes offline?",
  ],
};

export function AiAssistantPanel({
  open,
  onClose,
  context,
  courses,
  aiEnabled,
  onToggleAiEnabled,
  simulateOutage,
  onToggleSimulateOutage,
  chunkDelayMs = 45,
}: AiAssistantPanelProps) {
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [lastPrompt, setLastPrompt] = useState<string>("");
  const [correctionDrafts, setCorrectionDrafts] = useState<Record<string, string>>({});
  const [correctionErrors, setCorrectionErrors] = useState<Record<string, string>>({});
  const [openCorrectionId, setOpenCorrectionId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isStreaming]);

  const cancelStream = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  };

  const runPrompt = async (rawPrompt: string) => {
    const prompt = rawPrompt.trim();
    if (!prompt || !aiEnabled) return;

    if (abortRef.current) {
      abortRef.current.abort();
    }

    const userMsg: AiMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: prompt,
      createdAt: new Date().toISOString(),
    };
    const assistantId = `asst-${Date.now() + 1}`;
    const placeholderMsg: AiMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      createdAt: new Date().toISOString(),
      streaming: true,
      feedback: null,
    };

    setLastPrompt(prompt);
    setMessages((prev) => [...prev, userMsg, placeholderMsg]);
    setInput("");
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await streamMockAiResponse({
        prompt,
        context,
        courses,
        simulateOutage,
        signal: controller.signal,
        chunkDelayMs,
        onChunk: (partial) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, content: partial, streaming: true } : m,
            ),
          );
        },
      });

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content: result.fullText,
                citations: result.citations,
                streaming: false,
              }
            : m,
        ),
      );
    } catch (err) {
      const isAbort = err instanceof Error && err.name === "AbortError";
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== assistantId) return m;
          if (isAbort) {
            return {
              ...m,
              streaming: false,
              cancelled: true,
              content: m.content
                ? `${m.content} (cancelled)`
                : "Response generation cancelled.",
            };
          }
          return {
            ...m,
            streaming: false,
            error:
              err instanceof Error
                ? err.message
                : "Unable to reach the AI assistant right now.",
          };
        }),
      );
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsStreaming(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runPrompt(input);
  };

  const handleFeedback = (messageId: string, rating: AiFeedbackRating) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, feedback: rating } : m)),
    );
    if (rating === "down") {
      setOpenCorrectionId(messageId);
    }
  };

  const handleSaveCorrection = (messageId: string) => {
    const raw = correctionDrafts[messageId] ?? "";
    const parsed = aiCorrectionSchema.safeParse({ correction: raw });
    if (!parsed.success) {
      setCorrectionErrors((prev) => ({
        ...prev,
        [messageId]:
          parsed.error.issues[0]?.message ?? "Please enter a valid correction.",
      }));
      return;
    }
    setCorrectionErrors((prev) => {
      const next = { ...prev };
      delete next[messageId];
      return next;
    });
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId ? { ...m, correction: parsed.data.correction } : m,
      ),
    );
    setOpenCorrectionId(null);
  };

  if (!open) return null;

  const suggestions = STARTER_PROMPTS[context.surface] ?? STARTER_PROMPTS.general;

  return (
    <aside
      role="complementary"
      aria-label="EduSphere Study and Author Assistant"
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl"
    >
      <div className="flex items-start justify-between border-b border-slate-200 px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </span>
            <h2 className="truncate text-sm font-semibold text-slate-900">
              EduSphere Study &amp; Author Assistant
            </h2>
          </div>
          <p className="mt-1 truncate text-xs text-slate-500">
            Context: {context.label} · Provider:{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5">{AI_PROVIDER_MODE}</code>
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close AI assistant"
          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Resilience / Fallback Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 py-2 text-xs">
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-700">
          <input
            type="checkbox"
            checked={aiEnabled}
            onChange={(e) => {
              if (!e.target.checked && isStreaming) cancelStream();
              onToggleAiEnabled(e.target.checked);
            }}
            className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          AI Enabled
        </label>
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-700">
          <input
            type="checkbox"
            checked={simulateOutage}
            onChange={(e) => onToggleSimulateOutage(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
          />
          Simulate outage
        </label>
        {messages.length > 0 ? (
          <button
            type="button"
            onClick={() => setMessages([])}
            className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
            Clear
          </button>
        ) : null}
      </div>

      {/* Body */}
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {!aiEnabled ? (
          <div
            role="status"
            className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700"
          >
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <WifiOff className="h-4 w-4 text-slate-500" aria-hidden="true" />
              AI Assistant Disabled
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Graceful fallback active. All core LMS workflows — lessons,
              assessments, assignments, authoring, and reporting — remain 100%
              usable without AI.
            </p>
          </div>
        ) : null}

        {aiEnabled && messages.length === 0 ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3 text-xs text-indigo-900">
              Advisory assistant running in simulated streaming mode (
              <code className="rounded bg-white/80 px-1 py-0.5">AI_PROVIDER=mock</code>
              ). Always verify answers against course readings and official rubrics.
            </div>
            <p className="text-xs font-medium text-slate-500">Suggested prompts</p>
            <div className="space-y-2">
              {suggestions.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void runPrompt(prompt)}
                  className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`rounded-xl p-3 text-xs leading-relaxed ${
              msg.role === "user"
                ? "ml-6 bg-indigo-600 text-white"
                : "mr-4 border border-slate-200 bg-slate-50 text-slate-800"
            }`}
          >
            {msg.role === "assistant" && msg.error ? (
              <div role="alert" className="space-y-2 text-rose-800">
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                  <span>{msg.error}</span>
                </div>
                {lastPrompt ? (
                  <button
                    type="button"
                    onClick={() => void runPrompt(lastPrompt)}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Retry
                  </button>
                ) : null}
              </div>
            ) : (
              <>
                <p className="whitespace-pre-wrap">{msg.content}</p>
                {msg.streaming ? (
                  <span
                    className="mt-1 inline-flex items-center gap-1 text-[11px] text-indigo-600"
                    aria-live="polite"
                  >
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    Streaming mock response…
                  </span>
                ) : null}
                {msg.cancelled ? (
                  <p className="mt-1 text-[11px] italic text-slate-500">
                    Generation stopped before completion.
                  </p>
                ) : null}

                {msg.citations && msg.citations.length > 0 ? (
                  <div className="mt-2.5 border-t border-slate-200 pt-2">
                    <p className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                      <BookOpen className="h-3 w-3" aria-hidden="true" />
                      Source references
                    </p>
                    <ul className="space-y-1">
                      {msg.citations.map((cit) => (
                        <li
                          key={cit.id}
                          className="rounded bg-white px-2 py-1 text-[11px] text-slate-600 ring-1 ring-slate-200"
                        >
                          <span className="font-medium text-slate-800">
                            {cit.lessonTitle}
                          </span>{" "}
                          — {cit.section}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {msg.role === "assistant" && !msg.streaming && !msg.cancelled ? (
                  <div className="mt-2.5 border-t border-slate-200 pt-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-500">Helpful?</span>
                      <button
                        type="button"
                        aria-label="Thumbs up"
                        aria-pressed={msg.feedback === "up"}
                        onClick={() => handleFeedback(msg.id, "up")}
                        className={`rounded p-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                          msg.feedback === "up"
                            ? "bg-emerald-100 text-emerald-700"
                            : "text-slate-500 hover:bg-slate-200"
                        }`}
                      >
                        <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Thumbs down"
                        aria-pressed={msg.feedback === "down"}
                        onClick={() => handleFeedback(msg.id, "down")}
                        className={`rounded p-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                          msg.feedback === "down"
                            ? "bg-rose-100 text-rose-700"
                            : "text-slate-500 hover:bg-slate-200"
                        }`}
                      >
                        <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setOpenCorrectionId((curr) =>
                            curr === msg.id ? null : msg.id,
                          )
                        }
                        className="ml-auto text-[11px] font-medium text-indigo-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                      >
                        {msg.correction ? "Edit correction" : "Suggest correction"}
                      </button>
                    </div>

                    {msg.correction && openCorrectionId !== msg.id ? (
                      <p className="mt-1.5 flex items-center gap-1 rounded bg-emerald-50 px-2 py-1 text-[11px] text-emerald-800">
                        <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                        Correction saved: {msg.correction}
                      </p>
                    ) : null}

                    {openCorrectionId === msg.id ? (
                      <div className="mt-2 space-y-1.5">
                        <label
                          htmlFor={`corr-${msg.id}`}
                          className="sr-only"
                        >
                          Correction note
                        </label>
                        <input
                          id={`corr-${msg.id}`}
                          type="text"
                          value={correctionDrafts[msg.id] ?? msg.correction ?? ""}
                          onChange={(e) =>
                            setCorrectionDrafts((prev) => ({
                              ...prev,
                              [msg.id]: e.target.value,
                            }))
                          }
                          placeholder="Suggest a factual correction or missing citation..."
                          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        />
                        {correctionErrors[msg.id] ? (
                          <p className="text-[11px] text-rose-600">
                            {correctionErrors[msg.id]}
                          </p>
                        ) : null}
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setOpenCorrectionId(null)}
                            className="rounded px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-200"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveCorrection(msg.id)}
                            className="rounded bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-700"
                          >
                            Save correction
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </>
            )}
          </div>
        ))}
        <div ref={endRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-slate-200 bg-white p-3"
      >
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <label htmlFor="ai-prompt-input" className="sr-only">
              Ask the EduSphere assistant
            </label>
            <textarea
              id="ai-prompt-input"
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={!aiEnabled || isStreaming}
              placeholder={
                aiEnabled
                  ? "Ask a study or authoring question..."
                  : "Enable AI Assistant above to ask a question"
              }
              className="w-full resize-none rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:bg-slate-100 disabled:text-slate-500"
            />
          </div>
          {isStreaming ? (
            <button
              type="button"
              onClick={cancelStream}
              className="inline-flex h-9 items-center gap-1 rounded-lg bg-rose-600 px-3 text-xs font-medium text-white transition hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
            >
              <Square className="h-3 w-3 fill-current" aria-hidden="true" />
              Cancel
            </button>
          ) : (
            <button
              type="submit"
              disabled={!aiEnabled || !input.trim()}
              aria-label="Send prompt"
              className="inline-flex h-9 items-center gap-1 rounded-lg bg-indigo-600 px-3 text-xs font-medium text-white transition hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              Send
            </button>
          )}
        </div>
      </form>
    </aside>
  );
}
