"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAppContext } from "@/components/AppContext";
import { ErrorBanner } from "@/components/ui/States";
import { signupWithApiOrMock } from "@/lib/api";
import {
  extractFieldErrors,
  getPasswordStrength,
  signupSchema,
  type SelfSignupRole,
} from "@/lib/validation";

const STRENGTH_COLORS: Record<string, string> = {
  Weak: "bg-rose-500",
  Fair: "bg-amber-500",
  Good: "bg-sky-500",
  Strong: "bg-emerald-600",
};

const ROLE_OPTIONS: Array<{
  value: SelfSignupRole;
  label: string;
  description: string;
}> = [
  {
    value: "learner",
    label: "Learner",
    description: "Enroll in courses, track progress, take assessments, earn certificates.",
  },
  {
    value: "instructor",
    label: "Instructor",
    description: "Teach cohorts, review submissions, monitor learner progress.",
  },
  {
    value: "course_author",
    label: "Course Author",
    description: "Design courses, topics, lessons, and assessments.",
  },
  {
    value: "assessor",
    label: "Assessor",
    description: "Grade assignments with rubrics and provide learner feedback.",
  },
];

export function SignupView() {
  const router = useRouter();
  const { setAuthSession } = useAppContext();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<SelfSignupRole>("learner");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const strength = getPasswordStrength(password);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const parsed = signupSchema.safeParse({
      fullName,
      email,
      role,
      password,
      confirmPassword,
    });
    if (!parsed.success) {
      setFieldErrors(extractFieldErrors(parsed.error));
      return;
    }

    setFieldErrors({});
    setLoading(true);
    try {
      const session = await signupWithApiOrMock({
        displayName: parsed.data.fullName,
        email: parsed.data.email,
        password: parsed.data.password,
        role: parsed.data.role,
      });
      setAuthSession(session.user, session.accessToken);
      router.push("/dashboard");
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Unable to create account.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <Link href="/" className="flex flex-col items-center">
            <img
              src="/edusphere-logo.jpg"
              alt="EduSphere logo"
              className="h-11 w-11 rounded-xl border border-slate-200 object-cover shadow-sm"
            />
          </Link>
          <h1 className="mt-3 text-xl font-semibold tracking-tight text-slate-900">
            Create your EduSphere account
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Choose your workspace role to get started.
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          {submitError ? (
            <div className="mb-4">
              <ErrorBanner title="Registration failed" message={submitError} />
            </div>
          ) : null}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <fieldset>
              <legend className="mb-1.5 block text-xs font-medium text-slate-700">
                I am joining as
              </legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {ROLE_OPTIONS.map((option) => {
                  const selected = role === option.value;
                  return (
                    <label
                      key={option.value}
                      className={`flex cursor-pointer flex-col rounded-md border p-2.5 text-left transition ${
                        selected
                          ? "border-indigo-500 bg-indigo-50/60"
                          : "border-slate-200 bg-white hover:bg-slate-50"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="signup-role"
                          value={option.value}
                          checked={selected}
                          onChange={() => setRole(option.value)}
                          className="h-3.5 w-3.5 border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span className="text-xs font-semibold text-slate-900">
                          {option.label}
                        </span>
                      </span>
                      <span className="mt-1 pl-5 text-[11px] leading-snug text-slate-600">
                        {option.description}
                      </span>
                    </label>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                Administrator accounts are provisioned internally.
              </p>
            </fieldset>

            <div>
              <label
                htmlFor="signup-name"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Full name
              </label>
              <input
                id="signup-name"
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                aria-invalid={Boolean(fieldErrors.fullName)}
                placeholder="Samira Rao"
                className={`w-full rounded-md border px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                  fieldErrors.fullName
                    ? "border-rose-400 focus:ring-rose-500/20"
                    : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20"
                }`}
              />
              {fieldErrors.fullName ? (
                <p role="alert" className="mt-1 text-xs text-rose-600">
                  {fieldErrors.fullName}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="signup-email"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Email address
              </label>
              <input
                id="signup-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={Boolean(fieldErrors.email)}
                placeholder="samira@example.com"
                className={`w-full rounded-md border px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                  fieldErrors.email
                    ? "border-rose-400 focus:ring-rose-500/20"
                    : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20"
                }`}
              />
              {fieldErrors.email ? (
                <p role="alert" className="mt-1 text-xs text-rose-600">
                  {fieldErrors.email}
                </p>
              ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="signup-password"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Password
                </label>
                <input
                  id="signup-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.password)}
                  placeholder="Min 8 chars"
                  className={`w-full rounded-md border px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                    fieldErrors.password
                      ? "border-rose-400 focus:ring-rose-500/20"
                      : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20"
                  }`}
                />
                {fieldErrors.password ? (
                  <p role="alert" className="mt-1 text-xs text-rose-600">
                    {fieldErrors.password}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="signup-confirm"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Confirm password
                </label>
                <input
                  id="signup-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.confirmPassword)}
                  placeholder="Repeat password"
                  className={`w-full rounded-md border px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                    fieldErrors.confirmPassword
                      ? "border-rose-400 focus:ring-rose-500/20"
                      : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20"
                  }`}
                />
                {fieldErrors.confirmPassword ? (
                  <p role="alert" className="mt-1 text-xs text-rose-600">
                    {fieldErrors.confirmPassword}
                  </p>
                ) : null}
              </div>
            </div>

            {password.length > 0 ? (
              <div className="space-y-1">
                <div className="flex gap-1">
                  {[1, 2, 3, 4].map((step) => (
                    <div
                      key={step}
                      className={`h-1 flex-1 rounded-full ${
                        step <= strength.score
                          ? STRENGTH_COLORS[strength.label]
                          : "bg-slate-200"
                      }`}
                    />
                  ))}
                </div>
                <p className="text-[11px] text-slate-500">
                  Password strength:{" "}
                  <span className="font-medium text-slate-700">
                    {strength.label}
                  </span>
                </p>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:bg-indigo-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              Create account
            </button>
          </form>
        </div>

        <p className="mt-4 text-center text-xs text-slate-600">
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-indigo-600 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
