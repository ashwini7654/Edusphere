"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  FilePenLine,
  GraduationCap,
  LayoutDashboard,
  Layers,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
  X,
} from "lucide-react";
import { AiAssistantPanel } from "@/components/AiAssistantPanel";
import { useAppContext } from "@/components/AppContext";
import { StatusBadge } from "@/components/ui/States";
import { ALL_ROLES, type UserRole } from "@/types/lms";

interface NavItem {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
    roles: ["Learner", "Instructor", "Course Author", "Assessor", "Administrator"],
  },
  {
    label: "Course Catalog",
    href: "/courses",
    icon: BookOpen,
    roles: ["Learner", "Instructor", "Course Author", "Administrator"],
  },
  {
    label: "Lesson Player",
    href: "/courses/cloud-foundations/lessons/cld-l1",
    icon: GraduationCap,
    roles: ["Learner", "Instructor"],
  },
  {
    label: "Assessment Runner",
    href: "/courses/cloud-foundations/assessments/cld-quiz-1",
    icon: ClipboardCheck,
    roles: ["Learner", "Assessor"],
  },
  {
    label: "Assignment Submit",
    href: "/courses/cloud-foundations/assignments/cld-asg-1",
    icon: FilePenLine,
    roles: ["Learner", "Assessor"],
  },
  {
    label: "Course Builder",
    href: "/author/courses",
    icon: Layers,
    roles: ["Instructor", "Course Author", "Administrator"],
  },
  {
    label: "Reports & Queue",
    href: "/admin/reports",
    icon: BarChart3,
    roles: ["Instructor", "Assessor", "Administrator"],
  },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const {
    activeRole,
    setActiveRole,
    courses,
    aiEnabled,
    setAiEnabled,
    simulateAiOutage,
    setSimulateAiOutage,
    aiOpen,
    setAiOpen,
    aiContext,
  } = useAppContext();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const visibleNavItems = NAV_ITEMS.filter((item) =>
    item.roles.includes(activeRole),
  );

  const isActive = (href: string) => {
    if (href === "/courses") return pathname === "/courses";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>

      {/* Top Navigation */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 lg:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 lg:inline-flex"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white shadow-sm">
              E
            </span>
            <div className="leading-tight">
              <span className="block text-sm font-bold text-slate-900">
                EduSphere
              </span>
              <span className="hidden text-[11px] font-medium text-slate-500 sm:block">
                Orion LMS
              </span>
            </div>
          </Link>

          <div className="hidden md:block">
            <StatusBadge tone="amber">Sandbox Demo</StatusBadge>
          </div>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2">
            <label
              htmlFor="role-switcher"
              className="hidden text-xs font-medium text-slate-600 sm:inline"
            >
              Role
            </label>
            <select
              id="role-switcher"
              aria-label="Switch active role"
              value={activeRole}
              onChange={(e) => setActiveRole(e.target.value as UserRole)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              {ALL_ROLES.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setAiOpen(!aiOpen)}
            aria-expanded={aiOpen}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              aiOpen
                ? "border-indigo-600 bg-indigo-600 text-white"
                : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">AI Assistant</span>
          </button>
        </div>
      </header>

      <div className="flex min-h-[calc(100vh-4rem)]">
        {/* Desktop Sidebar */}
        <aside
          aria-label="Primary navigation sidebar"
          className={`hidden shrink-0 border-r border-slate-200 bg-white transition-all duration-200 lg:flex lg:flex-col ${
            sidebarCollapsed ? "w-16" : "w-60"
          }`}
        >
          <nav aria-label="Workspace navigation" className="flex-1 space-y-1 p-3">
            {!sidebarCollapsed ? (
              <p className="mb-2 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {activeRole} Workspace
              </p>
            ) : null}
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={`flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    active
                      ? "bg-indigo-50 text-indigo-700"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {!sidebarCollapsed ? (
                    <span className="truncate">{item.label}</span>
                  ) : null}
                </Link>
              );
            })}
          </nav>

          {!sidebarCollapsed ? (
            <div className="border-t border-slate-200 p-4 text-[11px] text-slate-500">
              <p className="font-semibold text-slate-700">Orion LMS UI</p>
              <p className="mt-1">
                Role switcher previews navigation only. API enforces access.
              </p>
            </div>
          ) : null}
        </aside>

        {/* Mobile Sidebar Drawer */}
        {mobileMenuOpen ? (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div
              className="fixed inset-0 bg-slate-900/30"
              aria-hidden="true"
              onClick={() => setMobileMenuOpen(false)}
            />
            <nav
              aria-label="Mobile navigation"
              className="relative z-50 flex h-full w-64 flex-col border-r border-slate-200 bg-white p-4 shadow-xl"
            >
              <div className="mb-4 flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900">
                  {activeRole} Menu
                </span>
                <button
                  type="button"
                  aria-label="Close mobile menu"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="space-y-1">
                {visibleNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
                        active
                          ? "bg-indigo-50 text-indigo-700"
                          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </nav>
          </div>
        ) : null}

        {/* Main Content */}
        <main
          id="main-content"
          tabIndex={-1}
          className="min-w-0 flex-1 px-4 py-6 focus:outline-none sm:px-6 lg:px-8"
        >
          <div className="mx-auto max-w-6xl space-y-6">{children}</div>
        </main>
      </div>

      <AiAssistantPanel
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        context={aiContext}
        courses={courses}
        aiEnabled={aiEnabled}
        onToggleAiEnabled={setAiEnabled}
        simulateOutage={simulateAiOutage}
        onToggleSimulateOutage={setSimulateAiOutage}
      />
    </div>
  );
}
