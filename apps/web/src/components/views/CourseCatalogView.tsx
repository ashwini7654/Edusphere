"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BookOpen, Clock, Search, ShieldAlert, Users } from "lucide-react";
import { useAppContext } from "@/components/AppContext";
import {
  DemoBanner,
  EmptyState,
  StatusBadge,
} from "@/components/ui/States";
import { DEMO_DATA_NOTICE } from "@/lib/mockData";
import type { DifficultyLevel } from "@/types/lms";

export function CourseCatalogView() {
  const { courses, enrolledCourseIds, enrollInCourse } = useAppContext();

  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [difficultyFilter, setDifficultyFilter] = useState<"All" | DifficultyLevel>("All");

  const publishedCourses = useMemo(
    () => courses.filter((c) => c.status === "published"),
    [courses],
  );

  const categories = useMemo(() => {
    const unique = Array.from(new Set(publishedCourses.map((c) => c.category)));
    return ["All", ...unique];
  }, [publishedCourses]);

  const filteredCourses = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return publishedCourses.filter((course) => {
      const matchesQuery =
        !normalized ||
        course.title.toLowerCase().includes(normalized) ||
        course.code.toLowerCase().includes(normalized) ||
        course.summary.toLowerCase().includes(normalized);
      const matchesCategory =
        categoryFilter === "All" || course.category === categoryFilter;
      const matchesDifficulty =
        difficultyFilter === "All" || course.difficulty === difficultyFilter;
      return matchesQuery && matchesCategory && matchesDifficulty;
    });
  }, [publishedCourses, query, categoryFilter, difficultyFilter]);

  const clearFilters = () => {
    setQuery("");
    setCategoryFilter("All");
    setDifficultyFilter("All");
  };

  return (
    <div className="space-y-6">
      <DemoBanner message={DEMO_DATA_NOTICE} />

      <header>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Course Catalog
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Discover published courses, inspect prerequisite requirements, and
          enroll directly into your learning path.
        </p>
      </header>

      {/* Filters */}
      <section
        aria-label="Filter courses"
        className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3"
      >
        <div>
          <label
            htmlFor="catalog-search"
            className="mb-1 block text-xs font-medium text-slate-600"
          >
            Search
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="catalog-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title, code, or topic..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-8 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="catalog-category"
            className="mb-1 block text-xs font-medium text-slate-600"
          >
            Category
          </label>
          <select
            id="catalog-category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="catalog-difficulty"
            className="mb-1 block text-xs font-medium text-slate-600"
          >
            Difficulty
          </label>
          <select
            id="catalog-difficulty"
            value={difficultyFilter}
            onChange={(e) =>
              setDifficultyFilter(e.target.value as "All" | DifficultyLevel)
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="All">All levels</option>
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
          </select>
        </div>
      </section>

      <div className="flex items-center justify-between text-xs text-slate-600">
        <span>
          Showing <strong>{filteredCourses.length}</strong> of{" "}
          {publishedCourses.length} published courses
        </span>
        {(query || categoryFilter !== "All" || difficultyFilter !== "All") ? (
          <button
            type="button"
            onClick={clearFilters}
            className="font-medium text-indigo-600 hover:underline"
          >
            Clear filters
          </button>
        ) : null}
      </div>

      {filteredCourses.length === 0 ? (
        <EmptyState
          title="No matching courses found"
          description="Try broadening your search keywords or resetting the category and difficulty filters."
          action={
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              Reset filters
            </button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredCourses.map((course) => {
            const isEnrolled = enrolledCourseIds.includes(course.id);
            const firstLessonId = course.topics[0]?.lessons[0]?.id;
            const prereqNames = course.prerequisiteCourseIds.map(
              (pid) => courses.find((c) => c.id === pid)?.code ?? pid,
            );

            return (
              <article
                key={course.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-200 hover:shadow-md"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge tone="indigo">{course.code}</StatusBadge>
                    <StatusBadge
                      tone={
                        course.difficulty === "Beginner"
                          ? "emerald"
                          : course.difficulty === "Intermediate"
                            ? "sky"
                            : "amber"
                      }
                    >
                      {course.difficulty}
                    </StatusBadge>
                  </div>

                  <h2 className="mt-3 text-base font-semibold text-slate-900">
                    {course.title}
                  </h2>
                  <p className="mt-1 text-xs font-medium text-slate-500">
                    {course.category} · {course.instructorName}
                  </p>
                  <p className="mt-2 text-sm text-slate-600">{course.summary}</p>

                  {prereqNames.length > 0 ? (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <StatusBadge tone="amber">
                        <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                        Prereq: {prereqNames.join(", ")}
                      </StatusBadge>
                    </div>
                  ) : (
                    <div className="mt-3">
                      <StatusBadge tone="emerald">No prerequisites</StatusBadge>
                    </div>
                  )}
                </div>

                <div className="mt-5 space-y-3 border-t border-slate-100 pt-3">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {course.durationHours}h
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      {course.topics.reduce((a, t) => a + t.lessons.length, 0)} lessons
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      {course.enrolledCount}
                    </span>
                  </div>

                  {isEnrolled ? (
                    <div className="flex items-center gap-2">
                      <StatusBadge tone="emerald">Enrolled</StatusBadge>
                      {firstLessonId ? (
                        <Link
                          href={`/courses/${course.id}/lessons/${firstLessonId}`}
                          className="ml-auto inline-flex items-center rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                        >
                          Open Course
                        </Link>
                      ) : null}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => enrollInCourse(course.id)}
                      className="w-full rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white transition hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      Enroll (Demo)
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
