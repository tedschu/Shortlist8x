"use client";

import { useState } from "react";
import CompanyForm from "./CompanyForm";
import type { Company } from "@/types";
import type { CompanySuggestion } from "@/lib/pipeline/generateCompanySuggestions";

interface Props {
  onCompanyAdded: (company: Company) => void;
  eligible: boolean;
  nextEligibleAt: Date | null;
}

export default function CompanySuggestionsPanel({ onCompanyAdded, eligible, nextEligibleAt }: Props) {
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<CompanySuggestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [addingIndex, setAddingIndex] = useState<number | null>(null);

  async function handleGenerate() {
    if (!eligible) return;
    setLoading(true);
    setError(null);
    setSuggestions(null);
    setAddingIndex(null);
    try {
      const res = await fetch("/api/companies/suggest", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to generate suggestions");
        return;
      }
      setSuggestions(data.suggestions ?? []);
    } catch {
      setError("Network error — please try again");
    } finally {
      setLoading(false);
    }
  }

  function handleAdded(company: Company) {
    onCompanyAdded(company);
    setAddingIndex(null);
    setSuggestions((prev) => prev?.filter((_, i) => i !== addingIndex) ?? null);
  }

  const nextDateLabel = nextEligibleAt
    ? nextEligibleAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })
    : null;

  return (
    <div>
      <div className="flex items-center gap-3 flex-wrap">
        {/* Trigger button */}
        <button
          onClick={handleGenerate}
          disabled={loading || !eligible}
          title={!eligible ? `Add new companies to unlock, or wait until ${nextDateLabel}` : undefined}
          className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors ${
            eligible
              ? "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
              : "border-gray-200 bg-gray-50 text-gray-400 cursor-not-allowed"
          } disabled:opacity-60`}
        >
          {loading ? (
            <>
              <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
              Finding suggestions…
            </>
          ) : suggestions !== null && eligible ? (
            "Refresh suggestions"
          ) : (
            "Suggest companies for me"
          )}
        </button>

        {/* Eligibility note */}
        {!eligible && nextDateLabel && (
          <p className="text-xs text-gray-400">
            Add new companies to unlock, or available again on {nextDateLabel}
          </p>
        )}
      </div>
      <p className="mt-1.5 text-xs text-gray-400">
        Shortlist8x will analyze your role preferences, history, and current companies to recommend others you should track.
      </p>

      {error && (
        <p className="mt-2 text-sm text-red-600">{error}</p>
      )}

      {suggestions !== null && (
        <div className="mt-3 rounded-lg bg-white ring-1 ring-black/5 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
            <p className="text-sm font-medium text-gray-700">
              Companies you might want to track
            </p>
            <p className="text-xs text-gray-400">
              Based on your current list — verify before adding
            </p>
          </div>

          {suggestions.length === 0 ? (
            <p className="px-4 py-5 text-sm text-gray-400 text-center">
              No new suggestions — try again after adding more companies or ratings.
            </p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {suggestions.map((s, i) => (
                <li key={i} className="px-4 py-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-gray-900 text-sm">{s.name}</span>
                        {s.careersUrl && (
                          <a
                            href={s.careersUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-indigo-500 hover:underline truncate max-w-[200px]"
                            title={s.careersUrl}
                          >
                            {s.careersUrl.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                          </a>
                        )}
                      </div>
                      <p className="mt-0.5 text-sm text-gray-500">{s.reason}</p>
                    </div>
                    <button
                      onClick={() => setAddingIndex(addingIndex === i ? null : i)}
                      className="shrink-0 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors"
                    >
                      {addingIndex === i ? "Cancel" : "Add company"}
                    </button>
                  </div>

                  {addingIndex === i && (
                    <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 p-4">
                      <CompanyForm
                        prefill={{ name: s.name, careersUrl: s.careersUrl ?? "" }}
                        onSuccess={handleAdded}
                        onCancel={() => setAddingIndex(null)}
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
