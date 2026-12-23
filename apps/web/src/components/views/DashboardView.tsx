"use client";

import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Sparkles,
} from "lucide-react";
import { useAppContext } from "@/components/AppContext";
import {
  DemoBanner,
  EmptyState,
  ProgressBar,
  StatusBadge,
} from "@/components/ui/States";
import { DEMO_DATA_NOTICE } from "@/lib/mockData";

export function DashboardView() {
  const {
    activeRole,
    courses,
    enrolledCourseIds,
    completedLessonIds,
    recentGrades,
    certificates,
    openAiWithContext,
  } = useAppContext();

  const enrolledCourses = courses.filter((c) => enrolledCourseIds.includes(c.id));

  const upcomingDeadlines = enrolledCourses
    .flatMap((course) =>
      course.assignments.map((assignment) => ({
        courseId: course.id,
        courseTitle: course.title,
        assignmentId: assignment.id,
        title: assignment.title,
        dueDate: assignment.dueDate,
        maxPoints: assignment.maxPoints,
      })),
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const getCourseProgress = (courseId: string) => {
    const course = courses.find((c) => c.id === courseId);
    if (!course) return { completed: 0, total: 0, percent: 0, nextLessonId: "" };
    const allLessons = course.topics.flatMap((t) => t.lessons);
    const completed = allLessons.filter((l) =>
      completedLessonIds.includes(l.id),
    ).length;
    const total = allLessons.length;
    const nextLesson = allLessons.find((l) => !completedLessonIds.includes(l.id)) ?? allLessons[0];
    return {
      completed,
      total,
      percent: total === 0 ? 0 : Math.round((completed / total) * 100),
      nextLessonId: nextLesson?.id ?? "",
    };
  };

  return (
    <div className="space-y-6">
      <DemoBanner message={DEMO_DATA_NOTICE} />

      <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            {activeRole} Dashboard
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Welcome back to EduSphere
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track enrolled courses, upcoming deadlines, recent grades, and
            earned certificates.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              openAiWithContext({
                surface: "dashboard",
                label: "Learner Dashboard",
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-sm font-medium text-indigo-700 transition hover:bg-indigo-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Ask Study Assistant
          </button>
          <Link
            href="/courses"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            Browse Catalog
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </header>

      {/* Summary metrics */}
      <section aria-label="Learning summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <BookOpen className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            Enrolled Courses
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {enrolledCourses.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            Completed Lessons
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {completedLessonIds.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <CalendarClock className="h-4 w-4 text-amber-600" aria-hidden="true" />
            Upcoming Deadlines
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {upcomingDeadlines.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Award className="h-4 w-4 text-sky-600" aria-hidden="true" />
            Earned Certificates
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {certificates.length}
          </p>
        </div>
      </section>

      {/* Enrolled Courses */}
      <section aria-labelledby="enrolled-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="enrolled-heading" className="text-lg font-semibold text-slate-900">
            Enrolled Courses
          </h2>
          <Link
            href="/courses"
            className="text-xs font-medium text-indigo-600 hover:underline"
          >
            View all courses
          </Link>
        </div>

        {enrolledCourses.length === 0 ? (
          <EmptyState
            title="No enrolled courses yet"
            description="Explore the course catalog to enroll in your first course and start tracking progress."
            action={
              <Link
                href="/courses"
                className="inline-flex items-center rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                Open Course Catalog
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {enrolledCourses.map((course) => {
              const prog = getCourseProgress(course.id);
              return (
                <article
                  key={course.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge tone="indigo">{course.code}</StatusBadge>
                      <StatusBadge tone="neutral">{course.difficulty}</StatusBadge>
                    </div>
                    <h3 className="mt-3 text-base font-semibold text-slate-900">
                      {course.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600">{course.summary}</p>
                  </div>

                  <div className="mt-4 space-y-3">
                    <ProgressBar
                      value={prog.percent}
                      label={`${prog.completed} of ${prog.total} lessons complete`}
                    />
                    <div className="flex flex-wrap gap-2">
                      {prog.nextLessonId ? (
                        <Link
                          href={`/courses/${course.id}/lessons/${prog.nextLessonId}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                        >
                          Continue Learning
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      ) : null}
                      {course.assessments[0] ? (
                        <Link
                          href={`/courses/${course.id}/assessments/${course.assessments[0].id}`}
                          className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Take Assessment
                        </Link>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Upcoming Deadlines */}
        <section
          aria-labelledby="deadlines-heading"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2 id="deadlines-heading" className="text-base font-semibold text-slate-900">
            Upcoming Assignment Deadlines
          </h2>
          {upcomingDeadlines.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              No upcoming deadlines for your enrolled courses.
            </p>
          ) : (
            <ul className="mt-3 space-y-3">
              {upcomingDeadlines.map((item) => (
                <li
                  key={item.assignmentId}
                  className="rounded-lg border border-slate-100 bg-slate-50 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/courses/${item.courseId}/assignments/${item.assignmentId}`}
                      className="text-sm font-medium text-indigo-700 hover:underline"
                    >
                      {item.title}
                    </Link>
                    <StatusBadge tone="amber">Due {item.dueDate}</StatusBadge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.courseTitle} · {item.maxPoints} pts
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Recent Grades */}
        <section
          aria-labelledby="grades-heading"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2 id="grades-heading" className="text-base font-semibold text-slate-900">
            Recent Grades
          </h2>
          {recentGrades.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">No grades posted yet.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {recentGrades.slice(0, 4).map((grade) => (
                <li
                  key={grade.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {grade.itemTitle}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {grade.courseTitle} · {grade.gradedAt}
                    </p>
                  </div>
                  <StatusBadge
                    tone={grade.status === "Passed" || grade.percent >= 70 ? "emerald" : "amber"}
                  >
                    {grade.scoreLabel}
                  </StatusBadge>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Earned Certificates */}
        <section
          aria-labelledby="certificates-heading"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2 id="certificates-heading" className="text-base font-semibold text-slate-900">
            Earned Certificates
          </h2>
          {certificates.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              Complete all lessons and pass final assessments to unlock certificates.
            </p>
          ) : (
            <ul className="mt-3 space-y-3">
              {certificates.map((cert) => (
                <li
                  key={cert.id}
                  className="rounded-lg border border-emerald-100 bg-emerald-50/50 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-900">
                      {cert.courseTitle}
                    </span>
                    <StatusBadge tone="emerald">{cert.status}</StatusBadge>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    Issued {cert.issuedAt} · Ref:{" "}
                    <code className="rounded bg-white px-1 py-0.5 text-[11px]">
                      {cert.verificationCode}
                    </code>
                  </p>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-[11px] text-slate-500">
            Certificates are issued and cryptographically verified by the backend
            once all completion criteria pass.
          </p>
        </section>
      </div>
    </div>
  );
}
