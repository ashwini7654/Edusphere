"use client";

import { useState, type FormEvent } from "react";
import { Award, CheckCircle2, Printer, Search, ShieldCheck } from "lucide-react";
import { useAppContext } from "@/components/AppContext";
import { EmptyState, StatusBadge } from "@/components/ui/States";
import { certificateVerifySchema, extractFieldErrors } from "@/lib/validation";

export function CertificatesView() {
  const { certificates, user } = useAppContext();

  const [codeInput, setCodeInput] = useState("");
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifyResult, setVerifyResult] = useState<{
    valid: boolean;
    message: string;
    courseTitle?: string;
    learnerName?: string;
    issuedAt?: string;
  } | null>(null);

  const handleVerify = (e: FormEvent) => {
    e.preventDefault();
    setVerifyResult(null);
    const parsed = certificateVerifySchema.safeParse({ code: codeInput });
    if (!parsed.success) {
      const errs = extractFieldErrors(parsed.error);
      setVerifyError(errs.code ?? "Invalid code.");
      return;
    }
    setVerifyError(null);

    const normalized = parsed.data.code.toUpperCase();
    const match = certificates.find(
      (c) => c.verificationCode.toUpperCase() === normalized,
    );
    if (match) {
      setVerifyResult({
        valid: match.status === "Issued",
        message: "Certificate record verified.",
        courseTitle: match.courseTitle,
        learnerName: match.learnerName ?? user.displayName,
        issuedAt: match.issuedAt,
      });
    } else {
      setVerifyResult({
        valid: false,
        message: `No certificate found matching "${parsed.data.code}".`,
      });
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Certificates
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            View earned credentials, print verification copies, or look up any
            shareable verification code.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          Print Preview
        </button>
      </header>

      {/* Earned gallery */}
      {certificates.length === 0 ? (
        <EmptyState
          title="No certificates earned yet"
          description="Complete all lessons and pass required course assessments to unlock verifiable certificates."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {certificates.map((cert) => (
            <article
              key={cert.id}
              className="rounded-lg border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-md bg-emerald-50 text-emerald-700">
                    <Award className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                      EduSphere · {cert.courseCode ?? "CERT"}
                    </p>
                    <h2 className="text-base font-semibold text-slate-900">
                      {cert.courseTitle}
                    </h2>
                  </div>
                </div>
                <StatusBadge tone="emerald">{cert.status}</StatusBadge>
              </div>

              <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-xs">
                <div>
                  <dt className="text-slate-500">Recipient</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {cert.learnerName ?? user.displayName}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Issued date</dt>
                  <dd className="mt-0.5 font-medium tabular-nums text-slate-900">
                    {cert.issuedAt}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-slate-500">Verification code</dt>
                  <dd className="mt-1 inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-medium text-slate-800">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    {cert.verificationCode}
                  </dd>
                </div>
              </dl>
            </article>
          ))}
        </div>
      )}

      {/* Verification lookup */}
      <section
        aria-labelledby="verify-heading"
        className="rounded-lg border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
      >
        <h2 id="verify-heading" className="text-sm font-semibold text-slate-900">
          Verify a Certificate Code
        </h2>
        <p className="mt-0.5 text-xs text-slate-600">
          Matches against issued records via{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5">
            GET /api/v1/certificates/verify/:code
          </code>
          .
        </p>

        <form onSubmit={handleVerify} noValidate className="mt-3 flex flex-col gap-2 sm:flex-row">
          <div className="flex-1">
            <label htmlFor="verify-code" className="sr-only">
              Verification code
            </label>
            <input
              id="verify-code"
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="e.g., EDU-DEMO-9042-K7"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            Verify
          </button>
        </form>

        {verifyError ? (
          <p role="alert" className="mt-2 text-xs text-rose-600">
            {verifyError}
          </p>
        ) : null}

        {verifyResult ? (
          <div
            role="status"
            className={`mt-3 rounded-md border px-3.5 py-2.5 text-xs ${
              verifyResult.valid
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-rose-200 bg-rose-50 text-rose-900"
            }`}
          >
            <p className="flex items-center gap-1.5 font-semibold">
              {verifyResult.valid ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              ) : null}
              {verifyResult.message}
            </p>
            {verifyResult.valid ? (
              <p className="mt-1">
                {verifyResult.learnerName} · {verifyResult.courseTitle} (issued{" "}
                {verifyResult.issuedAt})
              </p>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
