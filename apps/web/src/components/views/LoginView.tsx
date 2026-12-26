"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import { useAppContext } from "@/components/AppContext";
import { ErrorBanner } from "@/components/ui/States";
import { LOCAL_DEMO_ACCOUNTS, loginWithApiOrMock } from "@/lib/api";
import { extractFieldErrors, loginSchema } from "@/lib/validation";

export function LoginView() {
  const router = useRouter();
  const { setAuthSession } = useAppContext();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showDemoAccounts, setShowDemoAccounts] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setFieldErrors(extractFieldErrors(parsed.error));
      return;
    }

    setFieldErrors({});
    setLoading(true);
    try {
      const session = await loginWithApiOrMock(
        parsed.data.email,
        parsed.data.password,
      );
      setAuthSession(session.user, session.accessToken);
      router.push("/dashboard");
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Unable to sign in right now.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <Link href="/" className="flex flex-col items-center">
            <img
              src="/edusphere-logo.jpg"
              alt="EduSphere logo"
              className="h-11 w-11 rounded-xl border border-slate-200 object-cover shadow-sm"
            />
          </Link>
          <h1 className="mt-3 text-xl font-semibold tracking-tight text-slate-900">
            Sign in to EduSphere
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Learning Management &amp; Assessment Platform
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          {submitError ? (
            <div className="mb-4">
              <ErrorBanner title="Sign-in failed" message={submitError} />
            </div>
          ) : null}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={Boolean(fieldErrors.email)}
                placeholder="you@edusphere.local"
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

            <div>
              <label
                htmlFor="login-password"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Password
              </label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={Boolean(fieldErrors.password)}
                placeholder="Enter your password"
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

            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:bg-indigo-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              Sign in
            </button>
          </form>

          {/* Subtle collapsed demo accounts helper */}
          <div className="mt-5 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => setShowDemoAccounts((v) => !v)}
              aria-expanded={showDemoAccounts}
              className="flex w-full items-center justify-between text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              <span>Local demo accounts</span>
              {showDemoAccounts ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
            {showDemoAccounts ? (
              <ul className="mt-2 space-y-1.5">
                {LOCAL_DEMO_ACCOUNTS.map((acc) => (
                  <li key={acc.email}>
                    <button
                      type="button"
                      onClick={() => {
                        setEmail(acc.email);
                        setPassword(acc.password);
                        setFieldErrors({});
                        setSubmitError(null);
                      }}
                      className="flex w-full items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left text-[11px] hover:border-indigo-300 hover:bg-indigo-50/40"
                    >
                      <span className="font-medium text-slate-800">{acc.role}</span>
                      <span className="truncate text-slate-500">{acc.email}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>

        <p className="mt-4 text-center text-xs text-slate-600">
          Don&apos;t have an account?{" "}
          <Link href="/signup" className="font-medium text-indigo-600 hover:underline">
            Create one
          </Link>
        </p>
      </div>
    </div>
  );
}
