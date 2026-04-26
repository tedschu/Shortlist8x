"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CATEGORY_KEYWORDS } from "@/lib/constants";
import type { ParsedPreferences } from "@/types";

interface Props {
  initial: ParsedPreferences;
  hasRunDigest?: boolean;
  scheduleEnabled?: boolean;
  resumeCount?: number;
}

const SENIORITY_OPTIONS = [
  "Intern",
  "Junior",
  "Mid-level",
  "Senior",
  "Staff",
  "Principal",
  "Lead",
  "Manager",
  "Director",
  "VP",
  "C-level",
];

const EXCLUDED_CATEGORY_OPTIONS = Object.keys(CATEGORY_KEYWORDS);

function TagInput({
  label,
  hint,
  values,
  onChange,
  placeholder,
}: {
  label: string;
  hint?: string;
  values: string[];
  onChange: (vals: string[]) => void;
  placeholder: string;
}) {
  const [input, setInput] = useState("");

  function add() {
    const val = input.trim();
    if (val && !values.includes(val)) {
      onChange([...values, val]);
    }
    setInput("");
  }

  function remove(val: string) {
    onChange(values.filter((v) => v !== val));
  }

  return (
    <div>
      <label className="block text-sm font-medium text-gray-700">{label}</label>
      {hint && <p className="text-xs text-gray-400 mt-0.5">{hint}</p>}
      <div className="mt-1 flex flex-wrap gap-1 rounded-md border border-gray-300 bg-white p-2 min-h-[42px]">
        {values.map((v) => (
          <span
            key={v}
            className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-800"
          >
            {v}
            <button
              type="button"
              onClick={() => remove(v)}
              className="text-indigo-500 hover:text-indigo-700"
            >
              ×
            </button>
          </span>
        ))}
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={values.length === 0 ? placeholder : ""}
          className="flex-1 min-w-[120px] border-0 p-0 text-sm focus:outline-none focus:ring-0"
        />
      </div>
      <p className="mt-0.5 text-xs text-gray-400">Press Enter or comma to add</p>
    </div>
  );
}

export default function PreferencesForm({ initial, hasRunDigest = false, scheduleEnabled = false, resumeCount = 0 }: Props) {
  const router = useRouter();
  const [prefs, setPrefs] = useState<ParsedPreferences>(initial);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [activating, setActivating] = useState(false);
  const [profileStatus, setProfileStatus] = useState<"idle" | "generating" | "ready" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [prefilling, setPrefilling] = useState(false);
  const [prefillNote, setPrefillNote] = useState<string | null>(null);

  function update(field: keyof ParsedPreferences, value: string[]) {
    setPrefs((p) => ({ ...p, [field]: value }));
    setSaved(false);
  }

  async function handlePrefill() {
    setPrefilling(true);
    setPrefillNote(null);
    try {
      const res = await fetch("/api/preferences/prefill-from-resume", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setPrefillNote(`Error: ${data.error ?? "Failed to parse resume"}`);
        return;
      }
      // Merge: add new items that aren't already present
      setPrefs((p) => ({
        ...p,
        targetRoles: [...p.targetRoles, ...data.targetRoles.filter((r: string) => !p.targetRoles.includes(r))],
        seniorityLevels: [...p.seniorityLevels, ...data.seniorityLevels.filter((s: string) => !p.seniorityLevels.includes(s))],
        keywords: [...p.keywords, ...data.keywords.filter((k: string) => !p.keywords.includes(k))],
        targetLocations: [...p.targetLocations, ...data.targetLocations.filter((l: string) => !p.targetLocations.includes(l))],
      }));
      setSaved(false);
      setPrefillNote(`Prefilled from "${data.resumeName}" — review the suggestions below for accuracy and save when ready.`);
    } catch {
      setPrefillNote("Network error — please try again.");
    } finally {
      setPrefilling(false);
    }
  }

  function updateSalary(field: "salaryMin" | "salaryMax", raw: string) {
    const digits = raw.replace(/\D/g, "");
    const val = digits === "" ? null : parseInt(digits, 10);
    setPrefs((p) => ({ ...p, [field]: val }));
    setSaved(false);
  }

  function toggleSeniority(level: string) {
    const next = prefs.seniorityLevels.includes(level)
      ? prefs.seniorityLevels.filter((s) => s !== level)
      : [...prefs.seniorityLevels, level];
    update("seniorityLevels", next);
  }

  function toggleExcluded(cat: string) {
    const next = prefs.excludedCategories.includes(cat)
      ? prefs.excludedCategories.filter((c) => c !== cat)
      : [...prefs.excludedCategories, cat];
    update("excludedCategories", next);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(prefs),
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error ?? "Something went wrong");
        return;
      }
      setSaved(true);
      router.refresh();
    } finally {
      setSaving(false);
    }

    // Generate candidate profile in background — don't block navigation
    setProfileStatus("generating");
    try {
      const profileRes = await fetch("/api/preferences/profile", { method: "POST" });
      setProfileStatus(profileRes.ok ? "ready" : "error");
    } catch {
      setProfileStatus("error");
    }
  }

  async function handleActivateDigest() {
    setError(null);
    setActivating(true);
    try {
      const res = await fetch("/api/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...prefs, activateSchedule: true }),
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error ?? "Something went wrong");
        return;
      }
      router.push("/?digestActivated=true");
    } finally {
      setActivating(false);
    }
  }

  const showActivateCTA = !scheduleEnabled && !hasRunDigest;

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Prefill from resume */}
      <div className="flex items-center gap-3 flex-wrap">
        <span className="spinning-border-pill">
          <button
            type="button"
            onClick={handlePrefill}
            disabled={prefilling}
            className="flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-60"
          >
            {prefilling ? (
              <>
                <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z" />
                </svg>
                Parsing resume…
              </>
            ) : (
              <>
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
                  <path d="M18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456zM16.894 20.567L16.5 21.75l-.394-1.183a2.25 2.25 0 00-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 001.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 001.423 1.423l1.183.394-1.183.394a2.25 2.25 0 00-1.423 1.423z" />
                </svg>
                Prefill from resume
              </>
            )}
          </button>
        </span>
        {prefillNote && (
          <p className={`text-sm ${prefillNote.startsWith("Error") || prefillNote.startsWith("Network") ? "text-red-600" : "text-green-600"}`}>
            {prefillNote}
          </p>
        )}
      </div>

      <div className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-black/5 space-y-5">
        <h2 className="text-base font-semibold text-gray-900">Target roles</h2>
        <TagInput
          label="Job titles you are looking for"
          hint="The AI will also find adjacent roles based on your resumes — this adds extra signal."
          values={prefs.targetRoles}
          onChange={(v) => update("targetRoles", v)}
          placeholder="e.g. Software Engineer, Product Manager"
        />
        <TagInput
          label="Keywords to boost"
          hint="Skills, technologies, or themes you want to prioritize."
          values={prefs.keywords}
          onChange={(v) => update("keywords", v)}
          placeholder="e.g. React, TypeScript, distributed systems"
        />
        <TagInput
          label="Preferred locations"
          hint="Include 'Remote' if you're open to remote work."
          values={prefs.targetLocations}
          onChange={(v) => update("targetLocations", v)}
          placeholder="e.g. Remote, New York, San Francisco"
        />
      </div>

      <div className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-black/5 space-y-4">
        <h2 className="text-base font-semibold text-gray-900">Seniority levels</h2>
        <p className="text-sm text-gray-500">Select all that apply.</p>
        <div className="flex flex-wrap gap-2">
          {SENIORITY_OPTIONS.map((level) => {
            const active = prefs.seniorityLevels.includes(level);
            return (
              <button
                key={level}
                type="button"
                onClick={() => toggleSeniority(level)}
                className={`rounded-full border px-3 py-1 text-sm font-medium transition-colors ${
                  active
                    ? "border-indigo-600 bg-indigo-600 text-white"
                    : "border-gray-300 bg-white text-gray-700 hover:border-indigo-400"
                }`}
              >
                {level}
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-black/5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Salary band (USD)</h2>
          <p className="mt-1 text-sm text-gray-500">
            Optional. Used as advisory context for AI scoring when salary info is present in a posting.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex-1">
            <label className="block text-xs font-medium text-gray-500 mb-1">Minimum</label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-gray-400 text-sm">$</span>
              <input
                type="text"
                inputMode="numeric"
                value={prefs.salaryMin ?? ""}
                onChange={(e) => updateSalary("salaryMin", e.target.value)}
                placeholder="e.g. 120000"
                className="w-full rounded-md border border-gray-300 pl-7 pr-3 py-2 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>
          <span className="text-gray-400 text-sm mt-5">–</span>
          <div className="flex-1">
            <label className="block text-xs font-medium text-gray-500 mb-1">Maximum <span className="font-normal text-gray-400">(optional)</span></label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-gray-400 text-sm">$</span>
              <input
                type="text"
                inputMode="numeric"
                value={prefs.salaryMax ?? ""}
                onChange={(e) => updateSalary("salaryMax", e.target.value)}
                placeholder="e.g. 180000"
                className="w-full rounded-md border border-gray-300 pl-7 pr-3 py-2 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-black/5 space-y-4">
        <h2 className="text-base font-semibold text-gray-900">Excluded job categories</h2>
        <p className="text-sm text-gray-500">
          Jobs matching these categories will be discarded before AI ranking.
        </p>
        <div className="flex flex-wrap gap-2">
          {EXCLUDED_CATEGORY_OPTIONS.map((cat) => {
            const active = prefs.excludedCategories.includes(cat);
            return (
              <button
                key={cat}
                type="button"
                onClick={() => toggleExcluded(cat)}
                className={`rounded-full border px-3 py-1 text-sm font-medium transition-colors ${
                  active
                    ? "border-red-600 bg-red-600 text-white"
                    : "border-gray-300 bg-white text-gray-700 hover:border-red-400"
                }`}
              >
                {active ? `✕ ${cat}` : cat}
              </button>
            );
          })}
        </div>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={saving || activating}
            className={`rounded-lg px-5 py-2 text-sm font-medium disabled:opacity-50 transition-colors ${
              showActivateCTA
                ? "border border-gray-300 bg-white text-gray-600 hover:bg-gray-50"
                : saved
                  ? "border border-gray-300 bg-white text-gray-600 hover:bg-gray-50"
                  : "bg-indigo-600 text-white hover:bg-indigo-700"
            }`}
          >
            {saving ? "Saving…" : saved ? "Saved ✓" : "Save"}
          </button>
          {profileStatus === "generating" && (
            <span className="text-sm text-gray-400">Generating profile…</span>
          )}
          {profileStatus === "ready" && !showActivateCTA && (
            <span className="text-sm text-green-600">Profile generated ✓</span>
          )}
          {profileStatus === "error" && (
            <span className="text-sm text-amber-600">Profile generation failed — try again from the panel below.</span>
          )}
        </div>

        {showActivateCTA && (
          resumeCount === 0 ? (
            <div className="flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5">
              <svg className="h-4 w-4 shrink-0 text-amber-500" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495zM10 5a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0v-3.5A.75.75 0 0110 5zm0 9a1 1 0 100-2 1 1 0 000 2z" clipRule="evenodd" />
              </svg>
              <p className="text-sm text-amber-800">
                A resume is required for accurate scoring.{" "}
                <Link href="/resumes" className="font-semibold underline underline-offset-2 hover:text-amber-900">
                  Upload one first →
                </Link>
              </p>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleActivateDigest}
              disabled={activating || saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60 transition-colors"
            >
              {activating ? (
                <>
                  <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                  </svg>
                  Activating…
                </>
              ) : (
                "Save & activate digest →"
              )}
            </button>
          )
        )}

        {!showActivateCTA && !hasRunDigest && (
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors"
          >
            Go to dashboard →
          </Link>
        )}
      </div>
    </form>
  );
}
