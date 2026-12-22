import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Layers,
  LayoutDashboard,
} from "lucide-react";
import { DemoBanner } from "@/components/ui/States";
import { DEMO_DATA_NOTICE } from "@/lib/mockData";

const QUICK_LINKS = [
  {
    href: "/dashboard",
    title: "Learner Dashboard",
    description: "Progress bars, deadlines, recent grades, and certificates.",
    icon: LayoutDashboard,
  },
  {
    href: "/courses",
    title: "Course Catalog",
    description: "Search and filter published courses with prerequisite badges.",
    icon: BookOpen,
  },
  {
    href: "/author/courses",
    title: "Course Author Builder",
    description: "Organize topics, lessons, prerequisites, and assessments.",
    icon: Layers,
  },
  {
    href: "/admin/reports",
    title: "Assessor & Admin Reports",
    description: "Cohort completion, pending queue, at-risk signals, and certificates.",
    icon: BarChart3,
  },
];

export default function HomePage() {
  return (
    <div className="space-y-6">
      <DemoBanner message={DEMO_DATA_NOTICE} />

      <section className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">
          Orion LMS
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          EduSphere Learning &amp; Assessment Platform
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
          Modular frontend for Learners, Instructors, Course Authors, Assessors,
          and Administrators — featuring prerequisite-aware navigation, timed
          assessments, Zod-validated submissions, and a resilient AI Study &amp;
          Author Assistant.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Open Learner Dashboard
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href="/courses"
            className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Explore Catalog
          </Link>
        </div>
      </section>

      <section aria-label="Workspace shortcuts" className="grid gap-4 sm:grid-cols-2">
        {QUICK_LINKS.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="group flex items-start gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300 hover:shadow-md"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  {item.title}
                </h2>
                <p className="mt-1 text-xs text-slate-600">{item.description}</p>
              </div>
            </Link>
          );
        })}
      </section>
    </div>
  );
}
