"use client";

import { useState, type FormEvent } from "react";
import {
  ClipboardPlus,
  Layers,
  Lock,
  Plus,
  Sparkles,
} from "lucide-react";
import { useAppContext } from "@/components/AppContext";
import {
  DemoBanner,
  Modal,
  RoleGateNotice,
  StatusBadge,
} from "@/components/ui/States";
import {
  addAssessmentSchema,
  addLessonSchema,
  extractFieldErrors,
} from "@/lib/validation";
import type { LessonType, UserRole } from "@/types/lms";

const ALLOWED_AUTHOR_ROLES: UserRole[] = [
  "Course Author",
  "Instructor",
  "Administrator",
];

export function AuthorBuilderView() {
  const {
    activeRole,
    setActiveRole,
    courses,
    addLessonToCourse,
    addAssessmentToCourse,
    setCourseStatus,
    openAiWithContext,
  } = useAppContext();

  const [selectedCourseId, setSelectedCourseId] = useState(
    courses[0]?.id ?? "cloud-foundations",
  );
  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [assessmentModalOpen, setAssessmentModalOpen] = useState(false);

  // Add Lesson form state
  const [lessonTopicId, setLessonTopicId] = useState("");
  const [lessonTitle, setLessonTitle] = useState("");
  const [lessonType, setLessonType] = useState<LessonType>("reading");
  const [lessonDuration, setLessonDuration] = useState("20");
  const [lessonSummary, setLessonSummary] = useState("");
  const [lessonPrereq, setLessonPrereq] = useState("");
  const [lessonErrors, setLessonErrors] = useState<Record<string, string>>({});

  // Add Assessment form state
  const [asmtTitle, setAsmtTitle] = useState("");
  const [asmtDesc, setAsmtDesc] = useState("");
  const [asmtDuration, setAsmtDuration] = useState("15");
  const [asmtMaxAttempts, setAsmtMaxAttempts] = useState("2");
  const [asmtPassing, setAsmtPassing] = useState("70");
  const [asmtErrors, setAsmtErrors] = useState<Record<string, string>>({});

  if (!ALLOWED_AUTHOR_ROLES.includes(activeRole)) {
    return (
      <RoleGateNotice
        activeRole={activeRole}
        allowedRoles={ALLOWED_AUTHOR_ROLES}
        sectionTitle="Instructor / Course Author Builder"
        onSwitchRole={setActiveRole}
      />
    );
  }

  const selectedCourse =
    courses.find((c) => c.id === selectedCourseId) ?? courses[0];

  const allLessonsInCourse = selectedCourse
    ? selectedCourse.topics.flatMap((t) => t.lessons)
    : [];

  const openAddLesson = () => {
    setLessonTopicId(selectedCourse?.topics[0]?.id ?? "");
    setLessonTitle("");
    setLessonType("reading");
    setLessonDuration("20");
    setLessonSummary("");
    setLessonPrereq("");
    setLessonErrors({});
    setLessonModalOpen(true);
  };

  const openAddAssessment = () => {
    setAsmtTitle("");
    setAsmtDesc("");
    setAsmtDuration("15");
    setAsmtMaxAttempts("2");
    setAsmtPassing("70");
    setAsmtErrors({});
    setAssessmentModalOpen(true);
  };

  const handleAddLesson = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedCourse) return;
    const parsed = addLessonSchema.safeParse({
      topicId: lessonTopicId,
      title: lessonTitle,
      type: lessonType,
      durationMinutes: Number(lessonDuration),
      summary: lessonSummary,
      prerequisiteLessonId: lessonPrereq || undefined,
    });
    if (!parsed.success) {
      setLessonErrors(extractFieldErrors(parsed.error));
      return;
    }

    addLessonToCourse(selectedCourse.id, parsed.data.topicId, {
      id: `lesson-${Date.now()}`,
      topicId: parsed.data.topicId,
      title: parsed.data.title,
      type: parsed.data.type,
      durationMinutes: parsed.data.durationMinutes,
      summary: parsed.data.summary,
      content: [parsed.data.summary],
      keyTakeaways: ["Draft takeaway — refine before publishing."],
      prerequisiteLessonIds: parsed.data.prerequisiteLessonId
        ? [parsed.data.prerequisiteLessonId]
        : [],
    });
    setLessonModalOpen(false);
  };

  const handleAddAssessment = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedCourse) return;
    const parsed = addAssessmentSchema.safeParse({
      title: asmtTitle,
      description: asmtDesc,
      durationMinutes: Number(asmtDuration),
      maxAttempts: Number(asmtMaxAttempts),
      passingScorePercent: Number(asmtPassing),
    });
    if (!parsed.success) {
      setAsmtErrors(extractFieldErrors(parsed.error));
      return;
    }

    addAssessmentToCourse(selectedCourse.id, {
      id: `asmt-${Date.now()}`,
      courseId: selectedCourse.id,
      title: parsed.data.title,
      description: parsed.data.description,
      durationMinutes: parsed.data.durationMinutes,
      maxAttempts: parsed.data.maxAttempts,
      passingScorePercent: parsed.data.passingScorePercent,
      questions: [],
    });
    setAssessmentModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <DemoBanner message="Authoring updates live in local sandbox state. Production versioning creates immutable published snapshots inside apps/api." />

      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            Authoring Studio ({activeRole})
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            Course Builder
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage course → topic → lesson hierarchy, prerequisites, and
            draft/publish status.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            openAiWithContext({
              surface: "author",
              label: `Course Builder · ${selectedCourse?.code ?? ""}`,
              courseId: selectedCourse?.id,
              courseTitle: selectedCourse?.title,
            })
          }
          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          Authoring AI Assistant
        </button>
      </header>

      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        {/* Course list */}
        <aside
          aria-label="Course selector"
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <h2 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            Courses
          </h2>
          <ul className="space-y-2">
            {courses.map((course) => {
              const active = course.id === selectedCourse?.id;
              return (
                <li key={course.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedCourseId(course.id)}
                    className={`w-full rounded-lg border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      active
                        ? "border-indigo-400 bg-indigo-50"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-indigo-700">
                        {course.code}
                      </span>
                      <StatusBadge
                        tone={course.status === "published" ? "emerald" : "amber"}
                      >
                        {course.status}
                      </StatusBadge>
                    </div>
                    <p className="mt-1 text-xs font-medium text-slate-900">
                      {course.title}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Course hierarchy editor */}
        {selectedCourse ? (
          <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <StatusBadge tone="indigo">{selectedCourse.code}</StatusBadge>
                  <StatusBadge
                    tone={
                      selectedCourse.status === "published" ? "emerald" : "amber"
                    }
                  >
                    {selectedCourse.status}
                  </StatusBadge>
                </div>
                <h2 className="mt-2 text-xl font-bold text-slate-900">
                  {selectedCourse.title}
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  {selectedCourse.summary}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setCourseStatus(
                      selectedCourse.id,
                      selectedCourse.status === "published"
                        ? "draft"
                        : "published",
                    )
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {selectedCourse.status === "published"
                    ? "Move to Draft"
                    : "Publish Course"}
                </button>
                <button
                  type="button"
                  onClick={openAddLesson}
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Lesson
                </button>
                <button
                  type="button"
                  onClick={openAddAssessment}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                >
                  <ClipboardPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Assessment
                </button>
              </div>
            </div>

            {/* Topics -> Lessons */}
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-slate-900">
                Topics &amp; Lessons Hierarchy
              </h3>
              {selectedCourse.topics.map((topic) => (
                <div
                  key={topic.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-4"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-slate-900">
                      {topic.title}
                    </h4>
                    <span className="text-xs text-slate-500">
                      {topic.lessons.length} lesson(s)
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {topic.description}
                  </p>

                  <ul className="mt-3 space-y-2">
                    {topic.lessons.map((lesson) => (
                      <li
                        key={lesson.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-medium text-slate-900">
                            {lesson.title}
                          </span>
                          <span className="ml-2 text-slate-500">
                            ({lesson.type} · {lesson.durationMinutes} min)
                          </span>
                        </div>
                        {lesson.prerequisiteLessonIds.length > 0 ? (
                          <StatusBadge tone="amber">
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            Requires{" "}
                            {lesson.prerequisiteLessonIds
                              .map(
                                (id) =>
                                  allLessonsInCourse.find((l) => l.id === id)
                                    ?.title ?? id,
                              )
                              .join(", ")}
                          </StatusBadge>
                        ) : (
                          <StatusBadge tone="emerald">Entry lesson</StatusBadge>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            {/* Assessments */}
            <div className="space-y-2 border-t border-slate-200 pt-4">
              <h3 className="text-sm font-semibold text-slate-900">
                Linked Assessments ({selectedCourse.assessments.length})
              </h3>
              {selectedCourse.assessments.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No assessments linked yet. Use &ldquo;Add Assessment&rdquo; to
                  create a draft check.
                </p>
              ) : (
                <ul className="space-y-2">
                  {selectedCourse.assessments.map((asmt) => (
                    <li
                      key={asmt.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                    >
                      <span className="font-medium text-slate-900">
                        {asmt.title}
                      </span>
                      <span className="text-slate-600">
                        {asmt.durationMinutes} min · Max {asmt.maxAttempts}{" "}
                        attempts · Pass {asmt.passingScorePercent}%
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        ) : null}
      </div>

      {/* Add Lesson Modal */}
      <Modal
        open={lessonModalOpen}
        title="Add Lesson"
        description="Creates a new lesson inside the selected topic (validated via Zod)."
        onClose={() => setLessonModalOpen(false)}
      >
        <form onSubmit={handleAddLesson} noValidate className="space-y-3">
          <div>
            <label
              htmlFor="lesson-topic"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Topic
            </label>
            <select
              id="lesson-topic"
              value={lessonTopicId}
              onChange={(e) => setLessonTopicId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {selectedCourse?.topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
            {lessonErrors.topicId ? (
              <p role="alert" className="mt-1 text-xs text-rose-600">
                {lessonErrors.topicId}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="lesson-title"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Lesson Title *
            </label>
            <input
              id="lesson-title"
              type="text"
              value={lessonTitle}
              onChange={(e) => setLessonTitle(e.target.value)}
              placeholder="e.g., Idempotent Queue Workers"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {lessonErrors.title ? (
              <p role="alert" className="mt-1 text-xs text-rose-600">
                {lessonErrors.title}
              </p>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="lesson-type"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Type
              </label>
              <select
                id="lesson-type"
                value={lessonType}
                onChange={(e) => setLessonType(e.target.value as LessonType)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="reading">Reading</option>
                <option value="video">Video</option>
                <option value="lab">Lab</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="lesson-duration"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Duration (min) *
              </label>
              <input
                id="lesson-duration"
                type="number"
                value={lessonDuration}
                onChange={(e) => setLessonDuration(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {lessonErrors.durationMinutes ? (
                <p role="alert" className="mt-1 text-xs text-rose-600">
                  {lessonErrors.durationMinutes}
                </p>
              ) : null}
            </div>
          </div>

          <div>
            <label
              htmlFor="lesson-prereq"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Prerequisite Lesson (optional)
            </label>
            <select
              id="lesson-prereq"
              value={lessonPrereq}
              onChange={(e) => setLessonPrereq(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">None</option>
              {allLessonsInCourse.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="lesson-summary"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Summary *
            </label>
            <textarea
              id="lesson-summary"
              rows={3}
              value={lessonSummary}
              onChange={(e) => setLessonSummary(e.target.value)}
              placeholder="Brief overview of the lesson objectives..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {lessonErrors.summary ? (
              <p role="alert" className="mt-1 text-xs text-rose-600">
                {lessonErrors.summary}
              </p>
            ) : null}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setLessonModalOpen(false)}
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              Save Lesson
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Assessment Modal */}
      <Modal
        open={assessmentModalOpen}
        title="Add Assessment"
        description="Configure time limits, attempt cap, and passing threshold."
        onClose={() => setAssessmentModalOpen(false)}
      >
        <form onSubmit={handleAddAssessment} noValidate className="space-y-3">
          <div>
            <label
              htmlFor="asmt-title"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Assessment Title *
            </label>
            <input
              id="asmt-title"
              type="text"
              value={asmtTitle}
              onChange={(e) => setAsmtTitle(e.target.value)}
              placeholder="e.g., Module 2 Mastery Quiz"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {asmtErrors.title ? (
              <p role="alert" className="mt-1 text-xs text-rose-600">
                {asmtErrors.title}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="asmt-desc"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Description *
            </label>
            <textarea
              id="asmt-desc"
              rows={2}
              value={asmtDesc}
              onChange={(e) => setAsmtDesc(e.target.value)}
              placeholder="Describe topics evaluated in this assessment..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {asmtErrors.description ? (
              <p role="alert" className="mt-1 text-xs text-rose-600">
                {asmtErrors.description}
              </p>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="asmt-duration"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Minutes *
              </label>
              <input
                id="asmt-duration"
                type="number"
                value={asmtDuration}
                onChange={(e) => setAsmtDuration(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {asmtErrors.durationMinutes ? (
                <p role="alert" className="mt-1 text-xs text-rose-600">
                  {asmtErrors.durationMinutes}
                </p>
              ) : null}
            </div>
            <div>
              <label
                htmlFor="asmt-attempts"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Max Attempts *
              </label>
              <input
                id="asmt-attempts"
                type="number"
                value={asmtMaxAttempts}
                onChange={(e) => setAsmtMaxAttempts(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {asmtErrors.maxAttempts ? (
                <p role="alert" className="mt-1 text-xs text-rose-600">
                  {asmtErrors.maxAttempts}
                </p>
              ) : null}
            </div>
            <div>
              <label
                htmlFor="asmt-passing"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Pass % *
              </label>
              <input
                id="asmt-passing"
                type="number"
                value={asmtPassing}
                onChange={(e) => setAsmtPassing(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {asmtErrors.passingScorePercent ? (
                <p role="alert" className="mt-1 text-xs text-rose-600">
                  {asmtErrors.passingScorePercent}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAssessmentModalOpen(false)}
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              Save Assessment
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
