"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import CompanyForm from "./CompanyForm";
import CompanySuggestionsPanel from "./CompanySuggestionsPanel";
import type { Company } from "@/types";

const ATS_LABELS: Record<string, string> = {
  greenhouse: "Greenhouse",
  lever: "Lever",
  ashby: "Ashby",
  workday: "Workday",
  workable: "Workable",
  recruitee: "Recruitee",
  homerun: "Homerun",
  rippling: "Rippling",
  phenom: "Phenom",
  teamtailor: "Teamtailor",
  smartrecruiters: "SmartRecruiters",
  bamboohr: "BambooHR",
  breezy: "Breezy HR",
  manual: "Manual",
};

interface StoredSuggestion {
  id: number;
  name: string;
  reason: string;
  careersUrl?: string;
}

interface Props {
  initialCompanies: Company[];
  suggestionsLastGeneratedAt?: string | null;
  initialSuggestions?: StoredSuggestion[];
  hasPreferences?: boolean;
}

export default function CompanyList({ initialCompanies, suggestionsLastGeneratedAt, initialSuggestions = [], hasPreferences = false }: Props) {
  const router = useRouter();
  const [companies, setCompanies] = useState<Company[]>(initialCompanies);

  // Track as state so eligibility updates immediately when suggestions are generated
  const [lastGeneratedAt, setLastGeneratedAt] = useState<Date | null>(
    suggestionsLastGeneratedAt ? new Date(suggestionsLastGeneratedAt) : null
  );

  // Compute suggestion eligibility: allowed if (a) no prior generation, (b) 7+ days have passed, or (c) new companies added since last generation
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const cooldownPassed = !lastGeneratedAt || lastGeneratedAt < sevenDaysAgo;
  const hasNewCompanies = lastGeneratedAt
    ? companies.some((c) => new Date(c.createdAt) > lastGeneratedAt)
    : true;
  const suggestEligible = cooldownPassed || hasNewCompanies;
  const nextEligibleAt = lastGeneratedAt && !cooldownPassed
    ? new Date(lastGeneratedAt.getTime() + 7 * 24 * 60 * 60 * 1000)
    : null;
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [warningModal, setWarningModal] = useState<Company | null>(null);

  function handleCreated(company: Company) {
    setCompanies((prev) => [...prev, company].sort((a, b) => a.name.localeCompare(b.name)));
    setShowForm(false);
    router.refresh();
  }

  function handleUpdated(company: Company) {
    setCompanies((prev) => prev.map((c) => (c.id === company.id ? company : c)));
    setEditing(null);
    router.refresh();
  }

  async function handleDelete(id: number) {
    if (!confirm("Delete this company and all its scraped jobs?")) return;
    setDeleting(id);
    try {
      await fetch(`/api/companies/${id}`, { method: "DELETE" });
      setCompanies((prev) => prev.filter((c) => c.id !== id));
      router.refresh();
    } finally {
      setDeleting(null);
    }
  }

  return (
    <div className="space-y-6">
      {companies.length === 0 && !showForm ? (
        <div className="rounded-lg border border-dashed border-gray-300 bg-white p-10 text-center">
          <p className="text-sm text-gray-500">No companies yet.</p>
          <button
            onClick={() => setShowForm(true)}
            className="mt-3 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Add your first company
          </button>
        </div>
      ) : (
        <>
          {showForm ? (
            <div className="rounded-lg bg-white ring-1 ring-black/5 p-6 shadow-sm">
              <h2 className="mb-4 text-base font-semibold text-gray-900">Add company</h2>
              <CompanyForm onSuccess={handleCreated} onCancel={() => setShowForm(false)} />
            </div>
          ) : (
            <button
              onClick={() => setShowForm(true)}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              + Add company
            </button>
          )}

          <CompanySuggestionsPanel
            initialSuggestions={initialSuggestions}
            onCompanyAdded={handleCreated}
            onSuggestionsGenerated={() => setLastGeneratedAt(new Date())}
            eligible={suggestEligible && hasPreferences}
            nextEligibleAt={nextEligibleAt}
            hasPreferences={hasPreferences}
          />

          {/* ── Mobile card list ── */}
          <div className="sm:hidden space-y-3">
            {companies.map((company) => (
              <div key={company.id} className="rounded-lg bg-white ring-1 ring-black/5 p-4 shadow-sm">
                {editing?.id === company.id ? (
                  <CompanyForm
                    initial={editing}
                    onSuccess={handleUpdated}
                    onCancel={() => setEditing(null)}
                  />
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-gray-900">{company.name}</span>
                      {company.isActive && company.lastScrapeWarning ? (
                        <button
                          onClick={() => setWarningModal(company)}
                          className="inline-flex rounded-full px-2 py-0.5 text-xs font-medium bg-amber-100 text-amber-700 hover:bg-amber-200"
                        >
                          ⚠ Limited
                        </button>
                      ) : (
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                          company.isActive ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"
                        }`}>
                          {company.isActive ? "Active" : "Paused"}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <span className="rounded bg-gray-100 px-1.5 py-0.5 font-medium text-gray-600">
                        {ATS_LABELS[company.atsType]}
                      </span>
                      <span className="font-mono truncate text-gray-400" title={company.slug}>
                        {company.slug}
                      </span>
                    </div>
                    <div className="flex gap-3 pt-1">
                      <button onClick={() => setEditing(company)} className="text-sm text-indigo-600 hover:underline">
                        Edit
                      </button>
                      <button
                        onClick={() => handleDelete(company.id)}
                        disabled={deleting === company.id}
                        className="text-sm text-red-500 hover:underline disabled:opacity-50"
                      >
                        {deleting === company.id ? "Deleting…" : "Delete"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* ── Desktop table ── */}
          <div className="hidden sm:block overflow-hidden rounded-lg bg-white ring-1 ring-black/5 shadow-sm">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-gray-500">Company</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-500">ATS</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-500">Slug</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-500">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {companies.map((company) => (
                  <tr key={company.id}>
                    {editing?.id === company.id ? (
                      <td colSpan={5} className="px-4 py-4">
                        <CompanyForm
                          initial={editing}
                          onSuccess={handleUpdated}
                          onCancel={() => setEditing(null)}
                        />
                      </td>
                    ) : (
                      <>
                        <td className="px-4 py-3 font-medium text-gray-900">{company.name}</td>
                        <td className="px-4 py-3 text-gray-600">{ATS_LABELS[company.atsType]}</td>
                        <td className="max-w-xs px-4 py-3">
                          <span className="block truncate font-mono text-gray-500 text-xs" title={company.slug}>
                            {company.slug}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {company.isActive && company.lastScrapeWarning ? (
                            <button
                              onClick={() => setWarningModal(company)}
                              className="inline-flex rounded-full px-2 py-0.5 text-xs font-medium bg-amber-100 text-amber-700 hover:bg-amber-200"
                            >
                              ⚠ Limited
                            </button>
                          ) : (
                            <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                              company.isActive ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"
                            }`}>
                              {company.isActive ? "Active" : "Paused"}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button onClick={() => setEditing(company)} className="mr-3 text-indigo-600 hover:underline">
                            Edit
                          </button>
                          <button
                            onClick={() => handleDelete(company.id)}
                            disabled={deleting === company.id}
                            className="text-red-500 hover:underline disabled:opacity-50"
                          >
                            {deleting === company.id ? "Deleting…" : "Delete"}
                          </button>
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Scrape limitation modal */}
      {warningModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setWarningModal(null)}
        >
          <div
            className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <span className="text-xl leading-none mt-0.5">⚠</span>
              <div className="flex-1">
                <h3 className="text-base font-semibold text-gray-900">{warningModal.name}</h3>
                <p className="mt-2 text-sm text-gray-600 leading-relaxed">
                  We&apos;re still working on full support for this company&apos;s job board.
                  For now, we may not be able to pull all available jobs from this site.
                </p>
                <p className="mt-2 text-sm text-gray-600 leading-relaxed">
                  If tracking this company is a priority for you, let us know — your feedback
                  helps us decide what to fix next.
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => {
                  setWarningModal(null);
                  window.dispatchEvent(new CustomEvent("shortlist:open-feedback"));
                }}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Send feedback
              </button>
              <button
                onClick={() => setWarningModal(null)}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
