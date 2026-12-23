"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useAppContext } from "@/components/AppContext";
import {
  DemoBanner,
  EmptyState,
  Modal,
  StatusBadge,
} from "@/components/ui/States";
import { evaluateAssessmentAttemptDemo } from "@/lib/api";
import type { AssessmentAttemptSummary } from "@/types/lms";

export function AssessmentRunnerView({
  courseId,
  assessmentId,
}: {
  courseId: string;
  assessmentId: string;
}) {
  const { courses, attemptsByAssessment, recordAssessmentAttempt } =
    useAppContext();

  const course = courses.find((c) => c.id === courseId);
  const assessment = course?.assessments.find((a) => a.id === assessmentId);

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [attemptActive, setAttemptActive] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(
    (assessment?.durationMinutes ?? 15) * 60,
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [latestResult, setLatestResult] =
    useState<AssessmentAttemptSummary | null>(null);

  useEffect(() => {
    if (!attemptActive) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [attemptActive]);

  if (!course || !assessment) {
    return (
      <EmptyState
        title="Assessment not found"
        description="The requested assessment could not be located in this course."
        action={
          <Link
            href="/dashboard"
            className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white"
          >
            Back to Dashboard
          </Link>
        }
      />
    );
  }

  const pastAttempts = attemptsByAssessment[assessment.id] ?? [];
  const attemptsUsed = pastAttempts.length;
  const attemptsRemaining = Math.max(0, assessment.maxAttempts - attemptsUsed);

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const formattedTime = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

  const answeredCount = assessment.questions.filter((q) => answers[q.id]).length;
  const currentQuestion = assessment.questions[currentIdx];

  const startAttempt = () => {
    if (attemptsRemaining <= 0) return;
    setAnswers({});
    setCurrentIdx(0);
    setSecondsLeft(assessment.durationMinutes * 60);
    setLatestResult(null);
    setAttemptActive(true);
  };

  const confirmSubmit = () => {
    const attemptNumber = attemptsUsed + 1;
    const summary = evaluateAssessmentAttemptDemo(
      assessment,
      answers,
      attemptNumber,
    );
    recordAssessmentAttempt(summary, course.title, assessment.title);
    setLatestResult(summary);
    setAttemptActive(false);
    setConfirmOpen(false);
  };

  return (
    <div className="space-y-6">
      <DemoBanner message="Answer keys are never exposed to learners. Demo scoring runs locally in sandbox mode; production grading and attempt limits are enforced atomically in apps/api." />

      <header className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            {course.code} · {course.title}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            {assessment.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{assessment.description}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <StatusBadge tone="indigo">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            Timer: {formattedTime}
          </StatusBadge>
          <StatusBadge tone={attemptsRemaining > 0 ? "emerald" : "rose"}>
            Attempts remaining: {attemptsRemaining} / {assessment.maxAttempts}
          </StatusBadge>
        </div>
      </header>

      {/* Safe Result Summary */}
      {latestResult ? (
        <section
          role="status"
          aria-label="Assessment result summary"
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="flex items-start gap-3">
            {latestResult.passed ? (
              <CheckCircle2 className="h-7 w-7 shrink-0 text-emerald-600" aria-hidden="true" />
            ) : (
              <XCircle className="h-7 w-7 shrink-0 text-amber-600" aria-hidden="true" />
            )}
            <div className="flex-1">
              <h2 className="text-lg font-semibold text-slate-900">
                Attempt #{latestResult.attemptNumber} Submitted —{" "}
                {latestResult.passed ? "Passed" : "Review Recommended"}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Score summary: <strong>{latestResult.scorePercent}%</strong> (
                {latestResult.answeredCount}/{latestResult.totalQuestions}{" "}
                answered). Passing threshold: {assessment.passingScorePercent}%.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-1">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  Receipt: <code>{latestResult.receiptId}</code>
                </span>
                <span>Answer keys withheld for assessment integrity.</span>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* Runner */}
      {!attemptActive ? (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">
            Assessment Rules &amp; Start
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">
            <li>Time limit: {assessment.durationMinutes} minutes.</li>
            <li>Maximum attempts: {assessment.maxAttempts}.</li>
            <li>Questions: {assessment.questions.length} multiple-choice items.</li>
            <li>Passing score: {assessment.passingScorePercent}%.</li>
          </ul>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={attemptsRemaining <= 0}
              onClick={startAttempt}
              className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              {attemptsRemaining > 0
                ? attemptsUsed > 0
                  ? "Start Next Attempt"
                  : "Start Assessment"
                : "Attempt Limit Reached"}
            </button>
            <Link
              href="/dashboard"
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Return to Dashboard
            </Link>
          </div>
        </section>
      ) : currentQuestion ? (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <p className="text-xs font-semibold text-slate-500">
              Question {currentIdx + 1} of {assessment.questions.length} ·{" "}
              {answeredCount} answered
            </p>
            <div className="flex flex-wrap gap-1.5" aria-label="Question navigator">
              {assessment.questions.map((q, idx) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIdx(idx)}
                  aria-label={`Go to question ${idx + 1}`}
                  className={`h-7 w-7 rounded-md text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    idx === currentIdx
                      ? "bg-indigo-600 text-white"
                      : answers[q.id]
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {idx + 1}
                </button>
              ))}
            </div>
          </div>

          <fieldset>
            <legend className="text-base font-semibold text-slate-900">
              {currentQuestion.prompt}
            </legend>
            <p className="mt-1 text-xs text-slate-500">
              Topic reference: {currentQuestion.sectionRef}
            </p>

            <div className="mt-4 space-y-2.5">
              {currentQuestion.options.map((opt) => {
                const selected = answers[currentQuestion.id] === opt.id;
                return (
                  <label
                    key={opt.id}
                    className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm transition ${
                      selected
                        ? "border-indigo-500 bg-indigo-50 text-indigo-950"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name={`question-${currentQuestion.id}`}
                      value={opt.id}
                      checked={selected}
                      onChange={() =>
                        setAnswers((prev) => ({
                          ...prev,
                          [currentQuestion.id]: opt.id,
                        }))
                      }
                      className="h-4 w-4 border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>{opt.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <div className="flex gap-2">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={currentIdx >= assessment.questions.length - 1}
                onClick={() =>
                  setCurrentIdx((i) =>
                    Math.min(assessment.questions.length - 1, i + 1),
                  )
                }
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Next
              </button>
            </div>
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              Submit Assessment
            </button>
          </div>
        </section>
      ) : (
        <EmptyState
          title="No questions configured"
          description="This newly created assessment does not have questions yet. Add items in the Course Builder."
        />
      )}

      {/* Past Attempts */}
      {pastAttempts.length > 0 ? (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">
            Attempt History
          </h2>
          <ul className="mt-3 space-y-2 text-xs">
            {pastAttempts.map((att) => (
              <li
                key={att.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2"
              >
                <span>
                  Attempt #{att.attemptNumber} · Receipt{" "}
                  <code>{att.receiptId}</code>
                </span>
                <StatusBadge tone={att.passed ? "emerald" : "amber"}>
                  {att.scorePercent}% ({att.passed ? "Passed" : "Not Passed"})
                </StatusBadge>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Modal
        open={confirmOpen}
        title="Confirm Assessment Submission"
        description="Once submitted, this attempt counts toward your maximum attempt limit."
        onClose={() => setConfirmOpen(false)}
      >
        <p className="text-sm text-slate-700">
          You have answered <strong>{answeredCount}</strong> of{" "}
          <strong>{assessment.questions.length}</strong> questions. Ready to
          submit Attempt #{attemptsUsed + 1}?
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmOpen(false)}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Keep Reviewing
          </button>
          <button
            type="button"
            onClick={confirmSubmit}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700"
          >
            Confirm Submit
          </button>
        </div>
      </Modal>
    </div>
  );
}
