"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CATEGORY_KEYWORDS } from "@/lib/constants";
import type { ParsedPreferences } from "@/types";

interface Props {
  initial: ParsedPreferences;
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

export default function PreferencesForm({ initial }: Props) {
  const router = useRouter();
  const [prefs, setPrefs] = useState<ParsedPreferences>(initial);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update(field: keyof ParsedPreferences, value: string[]) {
    setPrefs((p) => ({ ...p, [field]: value }));
    setSaved(false);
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

  async function handleSubmit(e: React.FormEvent) {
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
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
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
          Jobs matching these categories will be discarded before AI ranking — no API cost.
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

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save preferences"}
        </button>
        {saved && <span className="text-sm text-green-600">Saved!</span>}
      </div>
    </form>
  );
}
