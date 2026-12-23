"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Layers,
  Plus,
  Sparkles,
  Users,
} from "lucide-react";
import { useAppContext } from "@/components/AppContext";
import {
  DemoBanner,
  EmptyState,
  ProgressBar,
  StatusBadge,
} from "@/components/ui/States";
import {
  AT_RISK_LEARNERS,
  CERTIFICATE_ELIGIBILITY_ROWS,
  COHORT_REPORTS,
  DEMO_DATA_NOTICE,
  PENDING_SUBMISSIONS_QUEUE,
} from "@/lib/mockData";

export function DashboardView() {
  const {
    activeRole,
    user,
    courses,
    enrolledCourseIds,
    completedLessonIds,
    recentGrades,
    certificates,
    openAiWithContext,
  } = useAppContext();

  const enrolledCourses = courses.filter((c) => enrolledCourseIds.includes(c.id));
  const publishedCourses = courses.filter((c) => c.status === "published");
  const draftCourses = courses.filter((c) => c.status === "draft");
  const totalLessonsAuthored = courses.reduce(
    (sum, c) => sum + c.topics.reduce((tSum, t) => tSum + t.lessons.length, 0),
    0,
  );
  const totalAssessmentsAuthored = courses.reduce(
    (sum, c) => sum + c.assessments.length,
    0,
  );
  const totalCohortLearners = COHORT_REPORTS.reduce(
    (sum, c) => sum + c.enrolledLearners,
    0,
  );
  const avgCompletion = Math.round(
    COHORT_REPORTS.reduce((sum, c) => sum + c.completionRatePercent, 0) /
      COHORT_REPORTS.length,
  );
  const avgWaitHours = Math.round(
    PENDING_SUBMISSIONS_QUEUE.reduce((sum, p) => sum + p.waitingHours, 0) /
      Math.max(1, PENDING_SUBMISSIONS_QUEUE.length),
  );
  const eligibleCerts = CERTIFICATE_ELIGIBILITY_ROWS.filter(
    (r) => r.eligibility === "Eligible",
  ).length;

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
    const nextLesson =
      allLessons.find((l) => !completedLessonIds.includes(l.id)) ?? allLessons[0];
    return {
      completed,
      total,
      percent: total === 0 ? 0 : Math.round((completed / total) * 100),
      nextLessonId: nextLesson?.id ?? "",
    };
  };

  return (
    <div className="space-y-6">
      {/* Shared Role-Aware Header */}
      <header className="flex flex-col gap-4 border-b border-[#E2E8F0] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {activeRole} Workspace · {user.displayName}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F172A]">
            Welcome back to EduSphere
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {activeRole === "Learner" &&
              "Track enrolled courses, upcoming deadlines, recent grades, and earned certificates."}
            {activeRole === "Instructor" &&
              "Monitor assigned cohorts, active learners, and pending submissions."}
            {activeRole === "Course Author" &&
              "Manage draft and published courses, lessons, and assessments."}
            {activeRole === "Assessor" &&
              "Review your pending grading queue, turnaround times, and rubric evaluations."}
            {activeRole === "Administrator" &&
              "Oversee system-wide cohort completion, at-risk learners, and certificate eligibility."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              openAiWithContext({
                surface: activeRole === "Course Author" ? "author" : "dashboard",
                label: `${activeRole} Dashboard`,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Sparkles className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
            Study Assistant
          </button>

          {activeRole === "Course Author" ? (
            <Link
              href="/author/courses"
              className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Create Course / Lesson
            </Link>
          ) : activeRole === "Assessor" || activeRole === "Administrator" ? (
            <Link
              href="/admin/reports"
              className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              Open Reports &amp; Queue
            </Link>
          ) : (
            <Link
              href="/courses"
              className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
            >
              Browse Catalog
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
        </div>
      </header>

      {/* ==================== INSTRUCTOR DASHBOARD ==================== */}
      {activeRole === "Instructor" ? (
        <div className="space-y-6">
          <section className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Assigned Courses</span>
                <BookOpen className="h-4 w-4 text-slate-400" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-[#0F172A]">
                {publishedCourses.length}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Active Learners</span>
                <Users className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-[#0F172A]">
                {totalCohortLearners}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Submissions to Review</span>
                <ClipboardList className="h-4 w-4 text-amber-600" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-[#0F172A]">
                {PENDING_SUBMISSIONS_QUEUE.length}
              </p>
            </div>
          </section>

          <section className="rounded-lg border border-[#E2E8F0] bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Assigned Courses Overview
              </h2>
              <div className="flex gap-3 text-xs font-medium">
                <Link href="/author/courses" className="text-indigo-600 hover:underline">
                  Course Builder
                </Link>
                <Link href="/admin/reports" className="text-indigo-600 hover:underline">
                  Reports &amp; Queue
                </Link>
              </div>
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {COHORT_REPORTS.map((cohort) => (
                <div
                  key={cohort.id}
                  className="rounded-md border border-slate-200 bg-slate-50 p-4"
                >
                  <p className="text-[11px] font-semibold text-indigo-700">
                    {cohort.cohortName}
                  </p>
                  <p className="mt-0.5 text-sm font-medium text-slate-900">
                    {cohort.courseTitle}
                  </p>
                  <div className="mt-3">
                    <ProgressBar
                      value={cohort.completionRatePercent}
                      label="Cohort completion"
                    />
                  </div>
                  <p className="mt-2 text-xs tabular-nums text-slate-600">
                    {cohort.enrolledLearners} active learners · {cohort.atRiskCount} at risk
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : null}

      {/* ==================== COURSE AUTHOR DASHBOARD ==================== */}
      {activeRole === "Course Author" ? (
        <div className="space-y-6">
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <p className="text-xs text-slate-500">Published Courses</p>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-emerald-700">
                {publishedCourses.length}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <p className="text-xs text-slate-500">Draft Courses</p>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-amber-700">
                {draftCourses.length}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <p className="text-xs text-slate-500">Lessons Authored</p>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-[#0F172A]">
                {totalLessonsAuthored}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <p className="text-xs text-slate-500">Assessments Authored</p>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-[#0F172A]">
                {totalAssessmentsAuthored}
              </p>
            </div>
          </section>

          <section className="rounded-lg border border-[#E2E8F0] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Draft vs Published Catalog
              </h2>
              <Link
                href="/author/courses"
                className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                Open Course Builder
              </Link>
            </div>
            <ul className="mt-4 divide-y divide-slate-100">
              {courses.map((course) => {
                const lessonCount = course.topics.reduce(
                  (sum, t) => sum + t.lessons.length,
                  0,
                );
                return (
                  <li
                    key={course.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">
                        {course.title}
                      </span>{" "}
                      <span className="text-slate-500">({course.code})</span>
                      <p className="mt-0.5 text-[11px] tabular-nums text-slate-500">
                        {lessonCount} lessons · {course.assessments.length} assessments
                      </p>
                    </div>
                    <StatusBadge
                      tone={course.status === "published" ? "emerald" : "amber"}
                    >
                      {course.status}
                    </StatusBadge>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      ) : null}

      {/* ==================== ASSESSOR DASHBOARD ==================== */}
      {activeRole === "Assessor" ? (
        <div className="space-y-6">
          <section className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Pending Grading Queue</span>
                <ClipboardCheck className="h-4 w-4 text-amber-600" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-[#0F172A]">
                {PENDING_SUBMISSIONS_QUEUE.length}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Average Turnaround</span>
                <Clock className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-[#0F172A]">
                {avgWaitHours}h
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>High Priority Reviews</span>
                <AlertTriangle className="h-4 w-4 text-rose-600" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-[#0F172A]">
                {PENDING_SUBMISSIONS_QUEUE.filter((p) => p.priority === "High").length}
              </p>
            </div>
          </section>

          <section className="rounded-lg border border-[#E2E8F0] bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Next Submissions to Grade
              </h2>
              <Link href="/admin/reports" className="text-xs font-medium text-indigo-600 hover:underline">
                View full queue &amp; reports
              </Link>
            </div>
            <ul className="mt-3 divide-y divide-slate-100">
              {PENDING_SUBMISSIONS_QUEUE.map((row) => (
                <li
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-medium text-slate-900">{row.itemTitle}</p>
                    <p className="text-[11px] text-slate-500">
                      {row.learnerLabel} · {row.courseTitle} · Waiting {row.waitingHours}h
                    </p>
                  </div>
                  <StatusBadge tone={row.priority === "High" ? "rose" : "neutral"}>
                    {row.priority}
                  </StatusBadge>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : null}

      {/* ==================== ADMINISTRATOR DASHBOARD ==================== */}
      {activeRole === "Administrator" ? (
        <div className="space-y-6">
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <p className="text-xs text-slate-500">System Cohort Completion</p>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-[#0F172A]">
                {avgCompletion}%
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <p className="text-xs text-slate-500">At-Risk Learners</p>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-rose-700">
                {AT_RISK_LEARNERS.length}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <p className="text-xs text-slate-500">Certificates Eligible</p>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-emerald-700">
                {eligibleCerts}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <p className="text-xs text-slate-500">Managed Courses</p>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-[#0F172A]">
                {courses.length}
              </p>
            </div>
          </section>

          <section className="grid gap-4 md:grid-cols-2">
            <Link
              href="/admin/reports"
              className="rounded-lg border border-[#E2E8F0] bg-white p-5 transition hover:border-indigo-300"
            >
              <h2 className="text-sm font-semibold text-slate-900">
                Admin Reports &amp; Moderation
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Inspect cohort KPIs, at-risk signals, pending submissions, and
                certificate eligibility.
              </p>
            </Link>
            <Link
              href="/author/courses"
              className="rounded-lg border border-[#E2E8F0] bg-white p-5 transition hover:border-indigo-300"
            >
              <h2 className="text-sm font-semibold text-slate-900">
                Course Management
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Review draft/published courses, topics, lesson prerequisites, and
                assessment definitions.
              </p>
            </Link>
          </section>
        </div>
      ) : null}

      {/* ==================== LEARNER DASHBOARD ==================== */}
      {activeRole === "Learner" ? (
        <>
          <section
            aria-label="Learning summary"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Enrolled Courses</span>
                <BookOpen className="h-4 w-4 text-slate-400" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-[#0F172A]">
                {enrolledCourses.length}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Completed Lessons</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-[#0F172A]">
                {completedLessonIds.length}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Upcoming Deadlines</span>
                <CalendarClock className="h-4 w-4 text-amber-600" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-[#0F172A]">
                {upcomingDeadlines.length}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Earned Certificates</span>
                <Award className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-[#0F172A]">
                {certificates.length}
              </p>
            </div>
          </section>

          <section aria-labelledby="enrolled-heading" className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 id="enrolled-heading" className="text-sm font-semibold text-[#0F172A]">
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
                    className="inline-flex items-center rounded-md bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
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
                      className="flex flex-col justify-between rounded-lg border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <StatusBadge tone="neutral">{course.code}</StatusBadge>
                          <StatusBadge tone="neutral">{course.difficulty}</StatusBadge>
                        </div>
                        <h3 className="mt-3 text-base font-semibold text-[#0F172A]">
                          {course.title}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {course.summary}
                        </p>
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
                              className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                            >
                              Continue Learning
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </Link>
                          ) : null}
                          {course.assessments[0] ? (
                            <Link
                              href={`/courses/${course.id}/assessments/${course.assessments[0].id}`}
                              className="inline-flex items-center rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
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

          <div className="grid gap-4 lg:grid-cols-3">
            <section
              aria-labelledby="deadlines-heading"
              className="rounded-lg border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
            >
              <h2 id="deadlines-heading" className="text-sm font-semibold text-[#0F172A]">
                Upcoming Assignment Deadlines
              </h2>
              {upcomingDeadlines.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  No upcoming deadlines for your enrolled courses.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {upcomingDeadlines.map((item) => (
                    <li key={item.assignmentId} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/courses/${item.courseId}/assignments/${item.assignmentId}`}
                          className="text-xs font-medium text-indigo-700 hover:underline"
                        >
                          {item.title}
                        </Link>
                        <StatusBadge tone="amber">{item.dueDate}</StatusBadge>
                      </div>
                      <p className="mt-0.5 text-[11px] tabular-nums text-slate-500">
                        {item.courseTitle} · {item.maxPoints} pts
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section
              aria-labelledby="grades-heading"
              className="rounded-lg border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
            >
              <h2 id="grades-heading" className="text-sm font-semibold text-[#0F172A]">
                Recent Grades
              </h2>
              {recentGrades.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">No grades posted yet.</p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {recentGrades.slice(0, 4).map((grade) => (
                    <li
                      key={grade.id}
                      className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-slate-900">
                          {grade.itemTitle}
                        </p>
                        <p className="truncate text-[11px] tabular-nums text-slate-500">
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

            <section
              aria-labelledby="certificates-heading"
              className="rounded-lg border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
            >
              <div className="flex items-center justify-between">
                <h2 id="certificates-heading" className="text-sm font-semibold text-[#0F172A]">
                  Earned Certificates
                </h2>
                <Link
                  href="/certificates"
                  className="text-[11px] font-medium text-indigo-600 hover:underline"
                >
                  Manage
                </Link>
              </div>
              {certificates.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  Complete all lessons and pass final assessments to unlock certificates.
                </p>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {certificates.map((cert) => (
                    <li
                      key={cert.id}
                      className="rounded-md border border-slate-200 bg-slate-50 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-900">
                          {cert.courseTitle}
                        </span>
                        <StatusBadge tone="emerald">{cert.status}</StatusBadge>
                      </div>
                      <p className="mt-1 text-[11px] tabular-nums text-slate-600">
                        Issued {cert.issuedAt} ·{" "}
                        <code className="rounded bg-white px-1 py-0.5 text-[10px]">
                          {cert.verificationCode}
                        </code>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      ) : null}

      <footer className="border-t border-[#E2E8F0] pt-3">
        <DemoBanner message={DEMO_DATA_NOTICE} />
      </footer>
    </div>
  );
}
