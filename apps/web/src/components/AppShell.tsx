"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Check,
  ChevronDown,
  ClipboardCheck,
  FilePenLine,
  GraduationCap,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import { AiAssistantPanel } from "@/components/AiAssistantPanel";
import { useAppContext } from "@/components/AppContext";
import { ALL_ROLES, type UserRole } from "@/types/lms";

interface NavItem {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  roles: UserRole[];
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: "Learn",
    items: [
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
        label: "Certificates",
        href: "/certificates",
        icon: Award,
        roles: ["Learner", "Instructor", "Administrator"],
      },
    ],
  },
  {
    title: "Teach",
    items: [
      {
        label: "Course Builder",
        href: "/author/courses",
        icon: Layers,
        roles: ["Instructor", "Course Author", "Administrator"],
      },
    ],
  },
  {
    title: "Admin",
    items: [
      {
        label: "Reports & Queue",
        href: "/admin/reports",
        icon: BarChart3,
        roles: ["Instructor", "Assessor", "Administrator"],
      },
    ],
  },
];

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    isAuthenticated,
    authReady,
    activeRole,
    setActiveRole,
    user,
    signOut,
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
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
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const isPublicRoute = pathname === "/" || pathname === "/login" || pathname === "/signup";

  useEffect(() => {
    if (!isPublicRoute && authReady && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isPublicRoute, authReady, isAuthenticated, router]);

  // Public landing and auth pages use a crisp full-bleed layout without sidebar chrome.
  if (isPublicRoute) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
        {children}
      </div>
    );
  }

  if (!authReady || !isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-sm text-slate-500">
        Redirecting to sign in...
      </div>
    );
  }

  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => item.roles.includes(activeRole)),
  })).filter((group) => group.items.length > 0);

  const isActive = (href: string) => {
    if (href === "/courses") return pathname === "/courses";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-indigo-600 focus:px-4 py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>

      {/* Top Bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#E2E8F0] bg-white px-4 sm:px-5">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 lg:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Menu className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 lg:inline-flex"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <Link
            href="/dashboard"
            className="flex items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <img
              src="/edusphere-logo.jpg"
              alt="EduSphere logo"
              className="h-7 w-7 rounded-md border border-slate-200 object-cover"
            />
            <div className="leading-none">
              <span className="block text-sm font-semibold tracking-tight text-[#0F172A]">
                EduSphere
              </span>
              <span className="hidden text-[10px] font-medium text-slate-500 sm:block">
                Learning Platform
              </span>
            </div>
          </Link>
        </div>

        {/* Center search shortcut */}
        <div className="hidden max-w-xs flex-1 px-4 md:block">
          <Link
            href="/courses"
            className="flex items-center justify-between rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs text-slate-500 transition hover:border-slate-300 hover:text-slate-700"
          >
            <span className="inline-flex items-center gap-2">
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              Search courses...
            </span>
            <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
              /
            </kbd>
          </Link>
        </div>

        {/* Right utilities */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="role-switcher"
              className="sr-only"
            >
              Role
            </label>
            <select
              id="role-switcher"
              aria-label="Switch active role"
              value={activeRole}
              onChange={(e) => setActiveRole(e.target.value as UserRole)}
              className="rounded-md border border-[#E2E8F0] bg-white px-2 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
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
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              aiOpen
                ? "border-indigo-600 bg-indigo-600 text-white"
                : "border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Assistant</span>
          </button>

          {/* Notifications Bell Popover */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v);
                setProfileOpen(false);
              }}
              aria-label={`Notifications (${unreadNotificationCount} unread)`}
              aria-expanded={notifOpen}
              className="relative rounded-md border border-[#E2E8F0] bg-white p-1.5 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadNotificationCount > 0 ? (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-semibold tabular-nums text-white">
                  {unreadNotificationCount}
                </span>
              ) : null}
            </button>

            {notifOpen ? (
              <div
                role="region"
                aria-label="Notifications panel"
                className="absolute right-0 mt-2 w-80 rounded-lg border border-[#E2E8F0] bg-white shadow-lg"
              >
                <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5">
                  <span className="text-xs font-semibold text-slate-900">
                    Notifications
                  </span>
                  {unreadNotificationCount > 0 ? (
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="text-[11px] font-medium text-indigo-600 hover:underline"
                    >
                      Mark all read
                    </button>
                  ) : null}
                </div>
                <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <li className="px-4 py-6 text-center text-xs text-slate-500">
                      You&apos;re all caught up.
                    </li>
                  ) : (
                    notifications.slice(0, 6).map((item) => (
                      <li
                        key={item.id}
                        className={`px-3.5 py-2.5 text-xs ${
                          item.read ? "bg-white" : "bg-indigo-50/40"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900">
                              {item.title}
                            </p>
                            <p className="mt-0.5 text-slate-600">
                              {item.message}
                            </p>
                          </div>
                          {!item.read ? (
                            <button
                              type="button"
                              aria-label="Mark as read"
                              onClick={() => markNotificationRead(item.id)}
                              className="shrink-0 rounded p-1 text-indigo-600 hover:bg-indigo-100"
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            ) : null}
          </div>

          {/* Profile Dropdown */}
          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => {
                setProfileOpen((v) => !v);
                setNotifOpen(false);
              }}
              aria-expanded={profileOpen}
              aria-label="User profile menu"
              className="flex items-center gap-2 rounded-md border border-[#E2E8F0] bg-white px-2 py-1 text-xs transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-[10px] font-semibold text-white">
                {initialsFor(user.displayName)}
              </span>
              <span className="hidden max-w-[100px] truncate font-medium text-slate-800 sm:inline">
                {user.displayName}
              </span>
              <ChevronDown className="h-3 w-3 text-slate-500" aria-hidden="true" />
            </button>

            {profileOpen ? (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-56 rounded-lg border border-[#E2E8F0] bg-white py-1 shadow-lg"
              >
                <div className="border-b border-slate-100 px-3 py-2">
                  <p className="truncate text-xs font-semibold text-slate-900">
                    {user.displayName}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">
                    {user.email}
                  </p>
                  <span className="mt-1.5 inline-flex rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                    {activeRole}
                  </span>
                </div>
                <Link
                  href="/certificates"
                  role="menuitem"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50"
                >
                  <Award className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  Certificates
                </Link>
                <Link
                  href="/settings"
                  role="menuitem"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50"
                >
                  <Settings className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  Account Settings
                </Link>
                <div className="my-1 border-t border-slate-100" />
                <Link
                  href="/login"
                  role="menuitem"
                  onClick={() => {
                    signOut();
                    setProfileOpen(false);
                  }}
                  className="flex items-center gap-2 px-3 py-2 text-xs text-rose-700 hover:bg-rose-50"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Sign Out
                </Link>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <div className="flex min-h-[calc(100vh-3.5rem)]">
        {/* Desktop Sidebar */}
        <aside
          aria-label="Primary navigation sidebar"
          className={`hidden shrink-0 border-r border-[#E2E8F0] bg-white transition-all duration-150 lg:flex lg:flex-col ${
            sidebarCollapsed ? "w-16" : "w-56"
          }`}
        >
          <nav aria-label="Workspace navigation" className="flex-1 space-y-5 p-3">
            {visibleGroups.map((group) => (
              <div key={group.title}>
                {!sidebarCollapsed ? (
                  <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {group.title}
                  </p>
                ) : null}
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = isActive(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        title={sidebarCollapsed ? item.label : undefined}
                        className={`flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                          active
                            ? "bg-slate-100 text-slate-900"
                            : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                        }`}
                      >
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            active ? "text-indigo-600" : "text-slate-400"
                          }`}
                          aria-hidden="true"
                        />
                        {!sidebarCollapsed ? (
                          <span className="truncate">{item.label}</span>
                        ) : null}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          <div className="border-t border-[#E2E8F0] p-3 space-y-1">
            <Link
              href="/settings"
              title={sidebarCollapsed ? "Settings" : undefined}
              className={`flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition ${
                pathname === "/settings"
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <Settings className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              {!sidebarCollapsed ? <span>Settings</span> : null}
            </Link>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen ? (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div
              className="fixed inset-0 bg-slate-900/30"
              aria-hidden="true"
              onClick={() => setMobileMenuOpen(false)}
            />
            <nav
              aria-label="Mobile navigation"
              className="relative z-50 flex h-full w-64 flex-col border-r border-[#E2E8F0] bg-white p-4 shadow-xl"
            >
              <div className="mb-4 flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">
                  EduSphere Menu
                </span>
                <button
                  type="button"
                  aria-label="Close mobile menu"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="space-y-4">
                {visibleGroups.map((group) => (
                  <div key={group.title}>
                    <p className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      {group.title}
                    </p>
                    <div className="space-y-0.5">
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const active = isActive(item.href);
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setMobileMenuOpen(false)}
                            aria-current={active ? "page" : undefined}
                            className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium ${
                              active
                                ? "bg-slate-100 text-slate-900"
                                : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                            }`}
                          >
                            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>{item.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </nav>
          </div>
        ) : null}

        {/* Main */}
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
