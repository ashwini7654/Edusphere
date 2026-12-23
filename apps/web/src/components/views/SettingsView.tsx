"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2 } from "lucide-react";
import { useAppContext } from "@/components/AppContext";
import { extractFieldErrors, profileUpdateSchema } from "@/lib/validation";

const TIMEZONES = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Warsaw",
  "Asia/Kolkata",
  "Asia/Singapore",
];

export function SettingsView() {
  const { user, updateProfile } = useAppContext();

  const [displayName, setDisplayName] = useState(user.displayName);
  const [bio, setBio] = useState(user.bio);
  const [timezone, setTimezone] = useState(user.timezone);
  const [prefs, setPrefs] = useState(user.notificationPrefs);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    const parsed = profileUpdateSchema.safeParse({ displayName, bio, timezone });
    if (!parsed.success) {
      setErrors(extractFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    updateProfile({
      displayName: parsed.data.displayName,
      bio: parsed.data.bio,
      timezone: parsed.data.timezone,
      notificationPrefs: prefs,
    });
    setSaved(true);
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Account Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage your profile details, timezone, and notification preferences.
        </p>
      </header>

      <form onSubmit={handleSave} noValidate className="space-y-6">
        <section className="rounded-lg border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <h2 className="text-sm font-semibold text-slate-900">Profile</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-name"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Display name
              </label>
              <input
                id="settings-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              {errors.displayName ? (
                <p role="alert" className="mt-1 text-xs text-rose-600">
                  {errors.displayName}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="settings-email"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Email
              </label>
              <input
                id="settings-email"
                type="email"
                value={user.email}
                disabled
                className="w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="settings-bio"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Short bio
              </label>
              <textarea
                id="settings-bio"
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="settings-timezone"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Timezone
              </label>
              <select
                id="settings-timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        <section className="rounded-lg border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <h2 className="text-sm font-semibold text-slate-900">
            Notification Preferences
          </h2>
          <div className="mt-4 space-y-3 text-sm text-slate-700">
            {(
              [
                ["deadlines", "Assignment deadlines & reminders"],
                ["grades", "Grades posted & assessor feedback"],
                ["certificates", "Certificate eligibility & issuance"],
                ["announcements", "Course announcements & release notes"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2.5 text-xs">
                <input
                  type="checkbox"
                  checked={prefs[key]}
                  onChange={(e) =>
                    setPrefs((prev) => ({ ...prev, [key]: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <h2 className="text-sm font-semibold text-slate-900">
            Password &amp; Security
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Password rotation will connect to the authenticated account endpoint
            once persistent database storage is enabled.
          </p>
          <button
            type="button"
            disabled
            className="mt-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-400"
          >
            Change password (coming with DB migration)
          </button>
        </section>

        <div className="flex items-center justify-between gap-3">
          {saved ? (
            <p
              role="status"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Settings saved.
            </p>
          ) : (
            <span />
          )}
          <button
            type="submit"
            className="rounded-md bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            Save changes
          </button>
        </div>
      </form>
    </div>
  );
}
