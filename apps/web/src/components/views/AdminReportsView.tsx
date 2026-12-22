"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Award,
  ClipboardList,
  Users,
} from "lucide-react";
import { useAppContext } from "@/components/AppContext";
import {
  DemoBanner,
  ProgressBar,
  RoleGateNotice,
  StatusBadge,
} from "@/components/ui/States";
import {
  AT_RISK_LEARNERS,
  CERTIFICATE_ELIGIBILITY_ROWS,
  COHORT_REPORTS,
  PENDING_SUBMISSIONS_QUEUE,
} from "@/lib/mockData";
import type { UserRole } from "@/types/lms";

const ALLOWED_REPORT_ROLES: UserRole[] = [
  "Assessor",
  "Instructor",
  "Administrator",
];

export function AdminReportsView() {
  const { activeRole, setActiveRole } = useAppContext();
  const [riskFilter, setRiskFilter] = useState<"All" | "High" | "Medium">("All");

  if (!ALLOWED_REPORT_ROLES.includes(activeRole)) {
    return (
      <RoleGateNotice
        activeRole={activeRole}
        allowedRoles={ALLOWED_REPORT_ROLES}
        sectionTitle="Assessor / Admin Reporting"
        onSwitchRole={setActiveRole}
      />
    );
  }

  const totalEnrolled = COHORT_REPORTS.reduce(
    (sum, c) => sum + c.enrolledLearners,
    0,
  );
  const avgCompletion = Math.round(
    COHORT_REPORTS.reduce((sum, c) => sum + c.completionRatePercent, 0) /
      COHORT_REPORTS.length,
  );
  const totalAtRisk = COHORT_REPORTS.reduce((sum, c) => sum + c.atRiskCount, 0);
  const eligibleCount = CERTIFICATE_ELIGIBILITY_ROWS.filter(
    (r) => r.eligibility === "Eligible",
  ).length;

  const filteredAtRisk = AT_RISK_LEARNERS.filter(
    (row) => riskFilter === "All" || row.riskLevel === riskFilter,
  );

  return (
    <div className="space-y-6">
      <DemoBanner message="Synthetic cohort metrics shown via mock fallback. In production, analytics compute runs in services/python-analytics and grade finalization in apps/api." />

      <header>
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
          Reporting &amp; Moderation ({activeRole})
        </p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">
          Assessor &amp; Admin Reports
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Monitor cohort completion, pending submissions queue, at-risk
          learners, and certificate eligibility.
        </p>
      </header>

      {/* KPI cards */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Users className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            Active Cohort Learners
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {totalEnrolled}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <ClipboardList className="h-4 w-4 text-amber-600" aria-hidden="true" />
            Pending Submissions
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {PENDING_SUBMISSIONS_QUEUE.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <AlertTriangle className="h-4 w-4 text-rose-600" aria-hidden="true" />
            At-Risk Learners
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{totalAtRisk}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Award className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            Avg Completion / Eligible
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {avgCompletion}%{" "}
            <span className="text-sm font-medium text-slate-500">
              ({eligibleCount} ready)
            </span>
          </p>
        </div>
      </section>

      {/* Cohort Completion Summary */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">
          Cohort Completion Summary
        </h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {COHORT_REPORTS.map((cohort) => (
            <div
              key={cohort.id}
              className="rounded-xl border border-slate-200 bg-slate-50 p-4"
            >
              <p className="text-xs font-semibold text-indigo-700">
                {cohort.cohortName}
              </p>
              <p className="mt-0.5 text-sm font-medium text-slate-900">
                {cohort.courseTitle}
              </p>
              <div className="mt-3">
                <ProgressBar
                  value={cohort.completionRatePercent}
                  label="Completion rate"
                />
              </div>
              <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
                <span>{cohort.enrolledLearners} learners</span>
                <span>Avg {cohort.averageScorePercent}%</span>
                <StatusBadge tone={cohort.atRiskCount >= 10 ? "rose" : "amber"}>
                  {cohort.atRiskCount} at risk
                </StatusBadge>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Pending Submissions Queue */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">
          Pending Submissions Queue
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-semibold">Learner</th>
                <th className="py-2 pr-3 font-semibold">Course</th>
                <th className="py-2 pr-3 font-semibold">Assignment</th>
                <th className="py-2 pr-3 font-semibold">Submitted</th>
                <th className="py-2 pr-3 font-semibold">Waiting</th>
                <th className="py-2 font-semibold">Priority</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {PENDING_SUBMISSIONS_QUEUE.map((row) => (
                <tr key={row.id}>
                  <td className="py-2.5 pr-3 font-medium text-slate-900">
                    {row.learnerLabel}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600">{row.courseTitle}</td>
                  <td className="py-2.5 pr-3 text-slate-700">{row.itemTitle}</td>
                  <td className="py-2.5 pr-3 text-slate-500">{row.submittedAt}</td>
                  <td className="py-2.5 pr-3 text-slate-600">
                    {row.waitingHours}h
                  </td>
                  <td className="py-2.5">
                    <StatusBadge
                      tone={row.priority === "High" ? "rose" : "neutral"}
                    >
                      {row.priority}
                    </StatusBadge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* At-Risk Learner Table */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">
            At-Risk Learner Signals
          </h2>
          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="risk-filter" className="text-slate-600">
              Risk level
            </label>
            <select
              id="risk-filter"
              value={riskFilter}
              onChange={(e) =>
                setRiskFilter(e.target.value as "All" | "High" | "Medium")
              }
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
            >
              <option value="All">All</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
            </select>
          </div>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-semibold">Learner</th>
                <th className="py-2 pr-3 font-semibold">Course</th>
                <th className="py-2 pr-3 font-semibold">Progress</th>
                <th className="py-2 pr-3 font-semibold">Missed Deadlines</th>
                <th className="py-2 pr-3 font-semibold">Risk</th>
                <th className="py-2 font-semibold">Signal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAtRisk.map((row) => (
                <tr key={row.id}>
                  <td className="py-2.5 pr-3 font-medium text-slate-900">
                    {row.learnerLabel}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600">{row.courseTitle}</td>
                  <td className="py-2.5 pr-3 text-slate-700">
                    {row.progressPercent}%
                  </td>
                  <td className="py-2.5 pr-3 text-slate-700">
                    {row.missedDeadlines}
                  </td>
                  <td className="py-2.5 pr-3">
                    <StatusBadge
                      tone={row.riskLevel === "High" ? "rose" : "amber"}
                    >
                      {row.riskLevel}
                    </StatusBadge>
                  </td>
                  <td className="py-2.5 text-slate-600">{row.signal}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Certificate Eligibility Overview */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">
          Certificate Eligibility Overview
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-semibold">Learner</th>
                <th className="py-2 pr-3 font-semibold">Course</th>
                <th className="py-2 pr-3 font-semibold">Lessons</th>
                <th className="py-2 pr-3 font-semibold">Assessment</th>
                <th className="py-2 pr-3 font-semibold">Assignments</th>
                <th className="py-2 pr-3 font-semibold">Status</th>
                <th className="py-2 font-semibold">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {CERTIFICATE_ELIGIBILITY_ROWS.map((row) => (
                <tr key={row.id}>
                  <td className="py-2.5 pr-3 font-medium text-slate-900">
                    {row.learnerLabel}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600">{row.courseTitle}</td>
                  <td className="py-2.5 pr-3 text-slate-700">
                    {row.lessonsCompleted}
                  </td>
                  <td className="py-2.5 pr-3">
                    {row.assessmentPassed ? "Passed" : "Incomplete"}
                  </td>
                  <td className="py-2.5 pr-3">
                    {row.assignmentsGraded ? "Graded" : "Pending"}
                  </td>
                  <td className="py-2.5 pr-3">
                    <StatusBadge
                      tone={
                        row.eligibility === "Eligible"
                          ? "emerald"
                          : row.eligibility === "Pending"
                            ? "amber"
                            : "rose"
                      }
                    >
                      {row.eligibility}
                    </StatusBadge>
                  </td>
                  <td className="py-2.5 text-slate-600">{row.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
