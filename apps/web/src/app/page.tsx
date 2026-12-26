"use client";

import Link from "next/link";
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Layers,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useAppContext } from "@/components/AppContext";

const PLATFORM_FEATURES = [
  {
    title: "Structured Course Hierarchy",
    description:
      "Organize courses into topics, lessons, and prerequisite graphs with sequential unlock enforcement.",
    icon: Layers,
  },
  {
    title: "Tamper-Resistant Assessments",
    description:
      "Timed quizzes, strict attempt limits, deterministic MCQ grading, and immutable submitted attempts.",
    icon: ClipboardCheck,
  },
  {
    title: "Rubric Grading & Certificates",
    description:
      "Assessor moderation workflows, actionable feedback, and verifiable completion certificates.",
    icon: Award,
  },
  {
    title: "AI Study & Author Assistant",
    description:
      "Grounded curriculum Q&A with source citations, prompt-injection guardrails, and graceful fallback.",
    icon: Sparkles,
  },
];

const ROLE_HIGHLIGHTS = [
  {
    role: "Learners",
    detail: "Track progress, complete unlocked lessons, take assessments, and earn verified certificates.",
    icon: BookOpen,
  },
  {
    role: "Course Authors & Instructors",
    detail: "Build versioned curricula, set prerequisites, and monitor cohort engagement.",
    icon: CheckCircle2,
  },
  {
    role: "Assessors & Administrators",
    detail: "Review rubric submissions, audit at-risk analytics, and oversee platform integrity.",
    icon: BarChart3,
  },
];

export default function HomePage() {
  const { isAuthenticated } = useAppContext();

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Public Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <img
              src="/edusphere-logo.jpg"
              alt="EduSphere logo"
              className="h-9 w-9 rounded-lg border border-slate-200 object-cover"
            />
            <div className="leading-tight">
              <span className="block text-base font-bold tracking-tight text-slate-900">
                EduSphere
              </span>
              <span className="block text-[11px] font-medium text-slate-500">
                Learning &amp; Assessment Platform
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-3">
            {isAuthenticated ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-indigo-700"
              >
                Open Portal
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
                >
                  Sign In
                </Link>
                <Link
                  href="/signup"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-indigo-700"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <main className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
        <section className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm sm:p-12">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Enterprise-Grade LMS &amp; Assessment Engine
          </div>
          <h1 className="mt-5 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            Modern Learning Management, Course Authoring &amp; Verified Certification
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600">
            EduSphere empowers organizations, instructors, and learners with
            prerequisite-enforced curricula, deterministic grading, rubric
            moderation, real-time cohort analytics, and grounded AI study support.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href={isAuthenticated ? "/dashboard" : "/login"}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
            >
              {isAuthenticated ? "Go to Dashboard" : "Sign In to EduSphere"}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            {!isAuthenticated ? (
              <Link
                href="/signup"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Create Learner Account
              </Link>
            ) : null}
          </div>
        </section>

        {/* Core Capabilities */}
        <section className="mt-12">
          <h2 className="text-lg font-semibold text-slate-900">
            Built for Every Stage of Learning Delivery
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PLATFORM_FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-slate-900">
                    {feat.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {feat.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Role-Based Portals */}
        <section className="mt-12 grid gap-4 md:grid-cols-3">
          {ROLE_HIGHLIGHTS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.role}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    {item.role}
                  </h3>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  {item.detail}
                </p>
              </div>
            );
          })}
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:px-6">
          <span>© 2026 EduSphere Learning Platform</span>
          <div className="flex items-center gap-4">
            <Link href="/login" className="hover:text-slate-800">
              Sign In
            </Link>
            <Link href="/signup" className="hover:text-slate-800">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
