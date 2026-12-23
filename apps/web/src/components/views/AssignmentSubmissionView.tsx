"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { CheckCircle2, FileUp, ListChecks } from "lucide-react";
import { useAppContext } from "@/components/AppContext";
import {
  DemoBanner,
  EmptyState,
  StatusBadge,
  type BadgeTone,
} from "@/components/ui/States";
import {
  assignmentSubmissionSchema,
  extractFieldErrors,
} from "@/lib/validation";
import type { SubmissionStatus } from "@/types/lms";

const STATUS_META: Record<
  SubmissionStatus,
  { label: string; tone: BadgeTone }
> = {
  not_started: { label: "Not Started", tone: "neutral" },
  draft: { label: "Draft Saved", tone: "amber" },
  submitted: { label: "Submitted", tone: "indigo" },
  graded: { label: "Graded", tone: "emerald" },
  needs_revision: { label: "Needs Revision", tone: "rose" },
};

export function AssignmentSubmissionView({
  courseId,
  assignmentId,
}: {
  courseId: string;
  assignmentId: string;
}) {
  const { courses, submissionsByAssignment, saveAssignmentSubmission } =
    useAppContext();

  const course = courses.find((c) => c.id === courseId);
  const assignment = course?.assignments.find((a) => a.id === assignmentId);
  const existing = assignment ? submissionsByAssignment[assignment.id] : undefined;

  const [submissionText, setSubmissionText] = useState(
    existing?.submissionText ?? "",
  );
  const [fileName, setFileName] = useState(existing?.fileName ?? "");
  const [fileType, setFileType] = useState(
    existing?.fileType ?? "application/pdf",
  );
  const [fileSizeMb, setFileSizeMb] = useState(
    existing?.fileSizeMb ? String(existing.fileSizeMb) : "1.2",
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);

  if (!course || !assignment) {
    return (
      <EmptyState
        title="Assignment not found"
        description="The requested assignment does not exist in this course."
        action={
          <Link
            href="/dashboard"
            className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white"
          >
            Return to Dashboard
          </Link>
        }
      />
    );
  }

  const currentStatus: SubmissionStatus = existing?.status ?? "not_started";
  const statusInfo = STATUS_META[currentStatus];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSubmittedNotice(null);

    const parsed = assignmentSubmissionSchema.safeParse({
      submissionText,
      fileName,
      fileType,
      fileSizeMb: Number(fileSizeMb),
    });

    if (!parsed.success) {
      setErrors(extractFieldErrors(parsed.error));
      return;
    }

    setErrors({});
    saveAssignmentSubmission({
      id: existing?.id ?? `sub-${assignment.id}-${Date.now()}`,
      assignmentId: assignment.id,
      courseId: course.id,
      learnerName: "Demo Learner",
      submissionText: parsed.data.submissionText,
      fileName: parsed.data.fileName,
      fileType: parsed.data.fileType,
      fileSizeMb: parsed.data.fileSizeMb,
      status: "submitted",
      submittedAt: new Date().toISOString(),
    });
    setSubmittedNotice(
      "Assignment submitted in demo mode. Server-side virus scanning, upload storage, and rubric grading happen in apps/api.",
    );
  };

  return (
    <div className="space-y-6">
      <DemoBanner message="Client-side Zod validation mirrors future API DTOs. File metadata is simulated; no real file is uploaded in sandbox mode." />

      <header className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            {course.code} · {course.title}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            {assignment.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{assignment.description}</p>
          <p className="mt-2 text-xs text-slate-500">
            Due <strong>{assignment.dueDate}</strong> · Max{" "}
            <strong>{assignment.maxPoints} pts</strong> · Allowed:{" "}
            {assignment.allowedFileTypes.join(", ")} (max {assignment.maxFileSizeMb} MB)
          </p>
        </div>
        <StatusBadge tone={statusInfo.tone}>{statusInfo.label}</StatusBadge>
      </header>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Rubric Preview */}
        <section
          aria-labelledby="rubric-heading"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2"
        >
          <div className="flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <h2 id="rubric-heading" className="text-base font-semibold text-slate-900">
              Rubric Preview
            </h2>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-2 font-semibold">Criterion</th>
                  <th className="py-2 text-right font-semibold">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {assignment.rubric.map((row) => (
                  <tr key={row.id}>
                    <td className="py-2.5 pr-2">
                      <p className="font-medium text-slate-900">{row.criterion}</p>
                      <p className="text-slate-500">{row.description}</p>
                    </td>
                    <td className="py-2.5 text-right font-semibold text-slate-800">
                      {row.maxPoints}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 font-semibold text-slate-900">
                  <td className="pt-2.5">Total</td>
                  <td className="pt-2.5 text-right">{assignment.maxPoints}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        {/* Submission Form */}
        <section
          aria-labelledby="submission-heading"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-3"
        >
          <div className="flex items-center gap-2">
            <FileUp className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <h2 id="submission-heading" className="text-base font-semibold text-slate-900">
              Submission Form
            </h2>
          </div>

          {submittedNotice ? (
            <div
              role="status"
              className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>{submittedNotice}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="submission-text"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Submission Summary *
              </label>
              <textarea
                id="submission-text"
                rows={4}
                value={submissionText}
                onChange={(e) => setSubmissionText(e.target.value)}
                aria-invalid={Boolean(errors.submissionText)}
                aria-describedby={
                  errors.submissionText ? "submission-text-error" : undefined
                }
                placeholder="Summarize your solution, key trade-offs, and verification notes..."
                className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                  errors.submissionText
                    ? "border-rose-400 focus:ring-rose-500/20"
                    : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20"
                }`}
              />
              {errors.submissionText ? (
                <p
                  id="submission-text-error"
                  role="alert"
                  className="mt-1 text-xs text-rose-600"
                >
                  {errors.submissionText}
                </p>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="file-name"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  File Name (metadata) *
                </label>
                <input
                  id="file-name"
                  type="text"
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  aria-invalid={Boolean(errors.fileName)}
                  placeholder="resilience-blueprint.pdf"
                  className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                    errors.fileName
                      ? "border-rose-400 focus:ring-rose-500/20"
                      : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20"
                  }`}
                />
                {errors.fileName ? (
                  <p role="alert" className="mt-1 text-xs text-rose-600">
                    {errors.fileName}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="file-size"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Size (MB) *
                </label>
                <input
                  id="file-size"
                  type="number"
                  step="0.1"
                  value={fileSizeMb}
                  onChange={(e) => setFileSizeMb(e.target.value)}
                  aria-invalid={Boolean(errors.fileSizeMb)}
                  className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                    errors.fileSizeMb
                      ? "border-rose-400 focus:ring-rose-500/20"
                      : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20"
                  }`}
                />
                {errors.fileSizeMb ? (
                  <p role="alert" className="mt-1 text-xs text-rose-600">
                    {errors.fileSizeMb}
                  </p>
                ) : null}
              </div>
            </div>

            <div>
              <label
                htmlFor="file-type"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                MIME Type
              </label>
              <select
                id="file-type"
                value={fileType}
                onChange={(e) => setFileType(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="application/pdf">PDF (application/pdf)</option>
                <option value="application/vnd.openxmlformats-officedocument.wordprocessingml.document">
                  DOCX (Word Document)
                </option>
                <option value="text/markdown">Markdown (text/markdown)</option>
                <option value="text/plain">Plain Text (text/plain)</option>
                <option value="application/zip">ZIP Archive (application/zip)</option>
              </select>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <Link
                href="/dashboard"
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </Link>
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-5 py-2 text-xs font-medium text-white transition hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                Submit Assignment
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
