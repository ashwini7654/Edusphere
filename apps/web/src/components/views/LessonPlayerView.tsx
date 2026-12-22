"use client";

import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  FlaskConical,
  Lock,
  PlayCircle,
  Sparkles,
  Unlock,
} from "lucide-react";
import { useAppContext } from "@/components/AppContext";
import {
  DemoBanner,
  EmptyState,
  StatusBadge,
} from "@/components/ui/States";
import type { Lesson } from "@/types/lms";

function LessonIcon({ type }: { type: Lesson["type"] }) {
  if (type === "video") return <PlayCircle className="h-4 w-4" aria-hidden="true" />;
  if (type === "lab") return <FlaskConical className="h-4 w-4" aria-hidden="true" />;
  return <FileText className="h-4 w-4" aria-hidden="true" />;
}

export function LessonPlayerView({
  courseId,
  lessonId,
}: {
  courseId: string;
  lessonId: string;
}) {
  const {
    courses,
    completedLessonIds,
    toggleLessonComplete,
    isLessonUnlocked,
    openAiWithContext,
  } = useAppContext();

  const course = courses.find((c) => c.id === courseId);
  if (!course) {
    return (
      <EmptyState
        title="Course not found"
        description={`No course matches identifier "${courseId}".`}
        action={
          <Link
            href="/courses"
            className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white"
          >
            Back to Catalog
          </Link>
        }
      />
    );
  }

  const orderedLessons = course.topics.flatMap((t) =>
    t.lessons.map((l) => ({ topic: t, lesson: l })),
  );
  const currentIndex = orderedLessons.findIndex((item) => item.lesson.id === lessonId);
  const currentEntry = currentIndex >= 0 ? orderedLessons[currentIndex] : undefined;

  if (!currentEntry) {
    return (
      <EmptyState
        title="Lesson not found"
        description={`This lesson does not exist in ${course.title}.`}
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

  const { lesson, topic } = currentEntry;
  const unlocked = isLessonUnlocked(course, lesson);
  const completed = completedLessonIds.includes(lesson.id);
  const prevEntry = currentIndex > 0 ? orderedLessons[currentIndex - 1] : undefined;
  const nextEntry =
    currentIndex < orderedLessons.length - 1
      ? orderedLessons[currentIndex + 1]
      : undefined;

  const missingPrereqs = lesson.prerequisiteLessonIds
    .filter((id) => !completedLessonIds.includes(id))
    .map(
      (id) =>
        orderedLessons.find((item) => item.lesson.id === id)?.lesson.title ?? id,
    );

  return (
    <div className="space-y-5">
      <DemoBanner message="Lock badges are strictly visual in this frontend demo. Authoritative lesson-unlock checks MUST be enforced server-side in apps/api." />

      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        {/* Course syllabus sidebar */}
        <aside
          aria-label="Course lessons outline"
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            {course.code}
          </p>
          <h2 className="mt-0.5 text-sm font-bold text-slate-900">
            {course.title}
          </h2>

          <div className="mt-4 space-y-4">
            {course.topics.map((t) => (
              <div key={t.id}>
                <h3 className="text-xs font-semibold text-slate-500">
                  {t.title}
                </h3>
                <ul className="mt-2 space-y-1">
                  {t.lessons.map((l) => {
                    const isUnlocked = isLessonUnlocked(course, l);
                    const isDone = completedLessonIds.includes(l.id);
                    const isCurrent = l.id === lesson.id;
                    return (
                      <li key={l.id}>
                        <Link
                          href={`/courses/${course.id}/lessons/${l.id}`}
                          aria-current={isCurrent ? "page" : undefined}
                          className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                            isCurrent
                              ? "bg-indigo-50 font-semibold text-indigo-700"
                              : "text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          <span className="truncate">{l.title}</span>
                          {isDone ? (
                            <CheckCircle2
                              className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                              aria-label="Completed"
                            />
                          ) : isUnlocked ? (
                            <Unlock
                              className="h-3.5 w-3.5 shrink-0 text-slate-400"
                              aria-label="Unlocked"
                            />
                          ) : (
                            <Lock
                              className="h-3.5 w-3.5 shrink-0 text-amber-600"
                              aria-label="Locked"
                            />
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>

          {course.assessments.length > 0 || course.assignments.length > 0 ? (
            <div className="mt-5 space-y-1.5 border-t border-slate-200 pt-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Evaluations
              </p>
              {course.assessments.map((a) => (
                <Link
                  key={a.id}
                  href={`/courses/${course.id}/assessments/${a.id}`}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
                >
                  <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {a.title}
                </Link>
              ))}
              {course.assignments.map((a) => (
                <Link
                  key={a.id}
                  href={`/courses/${course.id}/assignments/${a.id}`}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  {a.title}
                </Link>
              ))}
            </div>
          ) : null}
        </aside>

        {/* Lesson content area */}
        <article className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <p className="text-xs font-medium text-slate-500">{topic.title}</p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                {lesson.title}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <StatusBadge tone="indigo">
                  <LessonIcon type={lesson.type} />
                  {lesson.type}
                </StatusBadge>
                <StatusBadge tone="neutral">
                  {lesson.durationMinutes} min
                </StatusBadge>
                {completed ? (
                  <StatusBadge tone="emerald">Completed</StatusBadge>
                ) : unlocked ? (
                  <StatusBadge tone="sky">Unlocked</StatusBadge>
                ) : (
                  <StatusBadge tone="amber">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    Locked (Prerequisites Pending)
                  </StatusBadge>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                openAiWithContext({
                  surface: "lesson",
                  label: lesson.title,
                  courseId: course.id,
                  courseTitle: course.title,
                  lessonId: lesson.id,
                  lessonTitle: lesson.title,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Ask AI about this lesson
            </button>
          </div>

          {!unlocked ? (
            <section
              role="region"
              aria-label="Lesson locked"
              className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-900"
            >
              <div className="flex items-start gap-3">
                <Lock className="mt-0.5 h-6 w-6 shrink-0 text-amber-700" aria-hidden="true" />
                <div>
                  <h2 className="text-base font-semibold">Lesson Locked</h2>
                  <p className="mt-1 text-sm">
                    Complete the prerequisite lesson(s) first before opening this
                    content:
                  </p>
                  <ul className="mt-2 list-disc pl-5 text-sm font-medium">
                    {missingPrereqs.map((title) => (
                      <li key={title}>{title}</li>
                    ))}
                  </ul>
                  <p className="mt-3 text-xs text-amber-800">
                    Security note: This lock screen is a visual preview only. In
                    production, <code className="rounded bg-white/70 px-1 py-0.5">apps/api</code>{" "}
                    refuses unauthorized lesson reads and completions with HTTP 403.
                  </p>
                </div>
              </div>
            </section>
          ) : (
            <>
              {lesson.type === "video" ? (
                <div className="flex h-52 flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-900 text-center text-white">
                  <PlayCircle className="h-10 w-10 text-indigo-300" aria-hidden="true" />
                  <p className="mt-2 text-sm font-medium">
                    Video Player Placeholder (Sandbox)
                  </p>
                  <p className="mt-1 text-xs text-slate-300">
                    Signed streaming URLs will be issued by apps/api in production.
                  </p>
                </div>
              ) : null}

              <p className="text-sm font-medium text-slate-700">{lesson.summary}</p>

              <div className="space-y-3 text-sm leading-relaxed text-slate-700">
                {lesson.content.map((paragraph, idx) => (
                  <p key={idx}>{paragraph}</p>
                ))}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h2 className="text-sm font-semibold text-slate-900">
                  Key Takeaways
                </h2>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-700">
                  {lesson.keyTakeaways.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </div>
            </>
          )}

          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <div className="flex items-center gap-2">
              {prevEntry ? (
                <Link
                  href={`/courses/${course.id}/lessons/${prevEntry.lesson.id}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Previous
                </Link>
              ) : null}
              {nextEntry ? (
                <Link
                  href={`/courses/${course.id}/lessons/${nextEntry.lesson.id}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Next
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              ) : null}
            </div>

            <button
              type="button"
              disabled={!unlocked}
              onClick={() => toggleLessonComplete(lesson.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                !unlocked
                  ? "cursor-not-allowed bg-slate-200 text-slate-500"
                  : completed
                    ? "bg-emerald-600 text-white hover:bg-emerald-700"
                    : "bg-indigo-600 text-white hover:bg-indigo-700"
              }`}
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {completed ? "Completed (Click to undo)" : "Mark Lesson Complete"}
            </button>
          </div>
        </article>
      </div>
    </div>
  );
}
