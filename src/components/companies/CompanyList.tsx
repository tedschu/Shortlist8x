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
}

export default function CompanyList({ initialCompanies, suggestionsLastGeneratedAt, initialSuggestions = [] }: Props) {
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
            eligible={suggestEligible}
            nextEligibleAt={nextEligibleAt}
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
                        <span
                          className="inline-flex rounded-full px-2 py-0.5 text-xs font-medium bg-amber-100 text-amber-700 cursor-help"
                          title={company.lastScrapeWarning}
                        >
                          ⚠ Warning
                        </span>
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
                            <span
                              className="inline-flex rounded-full px-2 py-0.5 text-xs font-medium bg-amber-100 text-amber-700 cursor-help"
                              title={company.lastScrapeWarning}
                            >
                              ⚠ Warning
                            </span>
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
    </div>
  );
}
