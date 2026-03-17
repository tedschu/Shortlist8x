"use client";

import { useState } from "react";
import CompanyForm from "./CompanyForm";
import type { Company } from "@/types";

const SparklesIcon = () => (
  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
    <path d="M18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456zM16.894 20.567L16.5 21.75l-.394-1.183a2.25 2.25 0 00-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 001.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 001.423 1.423l1.183.394-1.183.394a2.25 2.25 0 00-1.423 1.423z" />
  </svg>
);

interface StoredSuggestion {
  id: number;
  name: string;
  reason: string;
  careersUrl?: string;
}

interface Props {
  initialSuggestions?: StoredSuggestion[];
  onCompanyAdded: (company: Company) => void;
  onSuggestionsGenerated: () => void;
  eligible: boolean;
  nextEligibleAt: Date | null;
  hasPreferences?: boolean;
  hasVerifiedCompany?: boolean;
}

export default function CompanySuggestionsPanel({
  initialSuggestions = [],
  onCompanyAdded,
  onSuggestionsGenerated,
  eligible,
  nextEligibleAt,
  hasPreferences = false,
  hasVerifiedCompany = false,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<StoredSuggestion[] | null>(
    initialSuggestions.length > 0 ? initialSuggestions : null
  );
  const [error, setError] = useState<string | null>(null);
  const [addingIndex, setAddingIndex] = useState<number | null>(null);
  const [resultsOpen, setResultsOpen] = useState(false);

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
      const fetched: StoredSuggestion[] = data.suggestions ?? [];
      setSuggestions(fetched);
      setResultsOpen(true); // auto-open on fresh generation
      onSuggestionsGenerated();
    } catch {
      setError("Network error — please try again");
    } finally {
      setLoading(false);
    }
  }

  function handleAdded(company: Company) {
    const removed = suggestions?.[addingIndex!];
    onCompanyAdded(company);
    const next = (suggestions ?? []).filter((_, i) => i !== addingIndex);
    setSuggestions(next.length > 0 ? next : null);
    setAddingIndex(null);
    if (removed) {
      fetch(`/api/companies/suggestions/${removed.id}`, { method: "DELETE" }).catch(() => {});
    }
  }

  const nextDateLabel = nextEligibleAt
    ? nextEligibleAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })
    : null;

  return (
    <div>
      {hasVerifiedCompany && (
        <>
          <div className="flex items-center gap-3 flex-wrap">
            <button
              onClick={handleGenerate}
              disabled={loading || !eligible}
              title={!hasPreferences ? "Set your preferences first so we can suggest relevant companies" : !eligible ? `Add new companies to unlock, or wait until ${nextDateLabel}` : undefined}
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
                <><SparklesIcon />Suggest more companies</>
              ) : (
                <><SparklesIcon />Suggest companies for me</>
              )}
            </button>

            {!hasPreferences && (
              <p className="text-xs text-gray-500">
                Set your preferences first so we can suggest relevant companies.
              </p>
            )}
            {hasPreferences && !eligible && nextDateLabel && (
              <p className="text-xs text-gray-500">
                Add new companies to unlock, or available again on {nextDateLabel}
              </p>
            )}
          </div>

          <p className="mt-1.5 text-xs text-gray-500">
            Shortlist8x will analyze your role preferences, history, and current companies to recommend others you should track.
          </p>
        </>
      )}

      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

      {suggestions !== null && (
        <div className="mt-3 rounded-lg bg-white ring-1 ring-black/5 shadow-sm overflow-hidden">
          <button
            type="button"
            onClick={() => setResultsOpen((o) => !o)}
            className="w-full px-4 py-3 bg-gray-50 hover:bg-gray-100 transition-colors flex items-center justify-between"
          >
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-gray-700">Companies you might want to track</span>
              {suggestions.length > 0 && (
                <span className="spinning-border-pill">
                  <span className="bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700">
                    {suggestions.length}
                  </span>
                </span>
              )}
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-gray-400 hidden sm:block">Based on your current list — verify before adding</span>
              <svg
                className={`h-4 w-4 text-gray-400 transition-transform ${resultsOpen ? "rotate-180" : ""}`}
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
              </svg>
            </div>
          </button>

          {resultsOpen && (
            suggestions.length === 0 ? (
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
            )
          )}
        </div>
      )}
    </div>
  );
}
