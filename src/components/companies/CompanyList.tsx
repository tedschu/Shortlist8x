"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import CompanyForm from "./CompanyForm";
import CompanySuggestionsPanel from "./CompanySuggestionsPanel";
import type { Company } from "@/types";

function getCompanyBoardUrl(company: Company): string | null {
  if (company.atsType === "manual") return company.sourceUrl ?? null;
  const urls: Record<string, string> = {
    greenhouse: `https://boards.greenhouse.io/${company.slug}`,
    lever: `https://jobs.lever.co/${company.slug}`,
    ashby: `https://jobs.ashbyhq.com/${company.slug}`,
    workday: company.slug,
    workable: `https://apply.workable.com/${company.slug}`,
    recruitee: `https://${company.slug}.recruitee.com`,
    homerun: company.slug,
    rippling: `https://ats.rippling.com/${company.slug}`,
    teamtailor: `https://${company.slug}.teamtailor.com`,
    smartrecruiters: `https://careers.smartrecruiters.com/${company.slug}`,
    bamboohr: `https://${company.slug}.bamboohr.com/careers`,
    breezy: `https://${company.slug}.breezy.hr`,
    icims: `https://${company.slug}.icims.com/jobs/search`,
  };
  return urls[company.atsType] ?? company.sourceUrl ?? null;
}

function NoListingsModal({ companyName, onClose, onEdit }: { companyName: string; onClose: () => void; onEdit: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-base font-semibold text-gray-900">No listings found — {companyName}</h3>
        <p className="mt-2 text-sm text-gray-600 leading-relaxed">
          We weren&apos;t able to find any job listings at this URL during the last digest. A few things to check:
        </p>
        <ul className="mt-3 rounded-lg bg-amber-50 border border-amber-100 p-3 space-y-2 text-sm text-gray-700">
          {[
            <>Make sure the URL links directly to a <strong>jobs listing page</strong>, not a general careers or culture page</>,
            <>Confirm there are currently <strong>open roles</strong> listed there</>,
            <>If the URL looks wrong, update it to the correct jobs page</>,
          ].map((item, i) => (
            <li key={i} className="flex gap-2">
              <span className="mt-0.5 shrink-0 text-amber-500">•</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-gray-500">
          If you&apos;ve checked all of this and the problem persists, this site may use a format we don&apos;t currently support.{" "}
          <button
            className="text-indigo-600 hover:underline"
            onClick={() => {
              onClose();
              window.dispatchEvent(new Event("shortlist:open-feedback"));
            }}
          >
            Send us feedback
          </button>{" "}
          and we&apos;ll look into it.
        </p>
        <div className="mt-5 flex gap-2">
          <button
            onClick={() => { onClose(); onEdit(); }}
            className="flex-1 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Update URL →
          </button>
          <button
            onClick={onClose}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

function PaginationWarningModal({ companyName, onClose }: { companyName: string; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-base font-semibold text-gray-900">Partial results — {companyName}</h3>
        <p className="mt-2 text-sm text-gray-600 leading-relaxed">
          We found listings on this page but detected pagination — there may be more jobs that we didn&apos;t retrieve. A few ways to improve coverage:
        </p>
        <ul className="mt-3 rounded-lg bg-amber-50 border border-amber-100 p-3 space-y-2 text-sm text-gray-700">
          {[
            <>Try a <strong>department or team-specific URL</strong> to get a smaller, more targeted list</>,
            <>Look for a <strong>per-page or results-per-page setting</strong> on the jobs page and increase it, then save that URL</>,
            <>Use a <strong>more specific URL</strong> (e.g. filter by location or role type) to narrow the listing</>,
          ].map((item, i) => (
            <li key={i} className="flex gap-2">
              <span className="mt-0.5 shrink-0 text-amber-500">•</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
        <div className="mt-5 flex justify-end">
          <button
            onClick={onClose}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}

function SuggestionsTooltip({ onDismiss }: { onDismiss: () => void }) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3">
      <p className="text-sm text-blue-800">
        You can also add these suggested companies (optional).
      </p>
      <button
        onClick={onDismiss}
        className="shrink-0 text-blue-400 hover:text-blue-600 transition-colors leading-none mt-0.5"
        aria-label="Dismiss"
      >
        ✕
      </button>
    </div>
  );
}

function UrlTooltip({
  onDismiss,
}: {
  onDismiss: () => void;
}) {
  return (
    <div className="relative mb-1">
      <div className="flex items-start justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3">
        <p className="text-sm text-blue-800">
          Check these URLs, making sure <span className="underline">there are job listings on the page</span> — if
          you find a better page, paste it back here.
        </p>
        <button
          onClick={onDismiss}
          className="shrink-0 text-blue-400 hover:text-blue-600 transition-colors leading-none mt-0.5"
          aria-label="Dismiss"
        >
          ✕
        </button>
      </div>
      {/* Arrow pointing down to first row */}
      <div className="absolute -bottom-2 left-6 h-4 w-4 rotate-45 border-b border-r border-blue-200 bg-blue-50" />
    </div>
  );
}

const ATS_LABELS: Record<string, string> = {
  greenhouse: "Greenhouse",
  lever: "Lever",
  ashby: "Ashby",
  workday: "Workday",
  workable: "Workable",
  recruitee: "Recruitee",
  icims: "iCIMS",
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
  resumeCount?: number;
}

export default function CompanyList({
  initialCompanies,
  suggestionsLastGeneratedAt,
  initialSuggestions = [],
  hasPreferences = false,
  resumeCount = 0,
}: Props) {
  const router = useRouter();
  const [companies, setCompanies] = useState<Company[]>(initialCompanies);

  const hasVerifiedCompany = companies.some((c) => c.isActive && c.urlVerified);

  // Two-step tooltip: 'url' → show check-URL hint above table
  //                   'suggestions' → show suggestions hint above panel
  //                   'done' → no tooltips
  const [tooltipStep, setTooltipStep] = useState<
    "url" | "suggestions" | "done"
  >(() => (initialCompanies.some((c) => !c.urlVerified) ? "url" : "done"));

  // Track as state so eligibility updates immediately when suggestions are generated
  const [lastGeneratedAt, setLastGeneratedAt] = useState<Date | null>(
    suggestionsLastGeneratedAt ? new Date(suggestionsLastGeneratedAt) : null,
  );

  // Compute suggestion eligibility: allowed if (a) no prior generation, (b) 7+ days have passed, or (c) new companies added since last generation
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const cooldownPassed = !lastGeneratedAt || lastGeneratedAt < sevenDaysAgo;
  const hasNewCompanies = lastGeneratedAt
    ? companies.some((c) => new Date(c.createdAt) > lastGeneratedAt)
    : true;
  const suggestEligible = cooldownPassed || hasNewCompanies;
  const nextEligibleAt =
    lastGeneratedAt && !cooldownPassed
      ? new Date(lastGeneratedAt.getTime() + 7 * 24 * 60 * 60 * 1000)
      : null;
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [noListingsCompany, setNoListingsCompany] = useState<Company | null>(null);
  const [paginationWarningCompany, setPaginationWarningCompany] = useState<Company | null>(null);
  const [dismissedPagination, setDismissedPagination] = useState<Set<number>>(new Set());

  function handleCreated(company: Company) {
    setCompanies((prev) =>
      [...prev, company].sort((a, b) => a.name.localeCompare(b.name)),
    );
    setShowForm(false);
    router.refresh();
  }

  function handleUpdated(company: Company) {
    // If the user saved edits on an unverified company, auto-mark it verified
    const wasUnverified =
      companies.find((c) => c.id === company.id)?.urlVerified === false;
    setCompanies((prev) =>
      prev.map((c) =>
        c.id === company.id
          ? {
              ...company,
              urlVerified: wasUnverified ? true : company.urlVerified,
            }
          : c,
      ),
    );
    if (wasUnverified) {
      fetch(`/api/companies/${company.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ urlVerified: true }),
      });
      // Advance tooltip when first URL is verified
      if (tooltipStep === "url") setTooltipStep("suggestions");
    }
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
      {noListingsCompany && (
        <NoListingsModal
          companyName={noListingsCompany.name}
          onClose={() => setNoListingsCompany(null)}
          onEdit={() => { setEditing(noListingsCompany); setNoListingsCompany(null); }}
        />
      )}
      {paginationWarningCompany && (
        <PaginationWarningModal
          companyName={paginationWarningCompany.name}
          onClose={() => setPaginationWarningCompany(null)}
        />
      )}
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
              <h2 className="mb-4 text-base font-semibold text-gray-900">
                Add company
              </h2>
              <CompanyForm
                onSuccess={handleCreated}
                onCancel={() => setShowForm(false)}
              />
            </div>
          ) : (
            <button
              onClick={() => setShowForm(true)}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              + Add company
            </button>
          )}

          {/* Tooltip 2: suggestions hint */}
          {tooltipStep === "suggestions" && (
            <SuggestionsTooltip onDismiss={() => setTooltipStep("done")} />
          )}

          <CompanySuggestionsPanel
            initialSuggestions={initialSuggestions}
            onCompanyAdded={handleCreated}
            onSuggestionsGenerated={() => setLastGeneratedAt(new Date())}
            eligible={suggestEligible && hasPreferences}
            nextEligibleAt={nextEligibleAt}
            hasPreferences={hasPreferences}
            hasVerifiedCompany={hasVerifiedCompany}
          />

          {/* ── Mobile card list ── */}
          <div className="sm:hidden space-y-3">
            {/* Tooltip 1: injected above first company card */}
            {tooltipStep === "url" && companies.length > 0 && (
              <UrlTooltip
                onDismiss={() => setTooltipStep("suggestions")}
              />
            )}
            {companies.map((company) => (
              <div
                key={company.id}
                className="rounded-lg bg-white ring-1 ring-black/5 p-4 shadow-sm"
              >
                {editing?.id === company.id ? (
                  <CompanyForm
                    initial={editing}
                    onSuccess={handleUpdated}
                    onCancel={() => setEditing(null)}
                    saveLabel={
                      !company.urlVerified ? "Looks good ✓" : undefined
                    }
                  />
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-gray-900">
                        {company.name}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                            !company.isActive
                              ? "bg-gray-100 text-gray-500"
                              : !company.urlVerified
                                ? "bg-amber-100 text-amber-700"
                                : "bg-green-100 text-green-700"
                          }`}
                        >
                          {!company.isActive
                            ? "Paused"
                            : !company.urlVerified
                              ? "Please review"
                              : "Active"}
                        </span>
                        {company.isActive && company.urlVerified && company.lastScrapeCount === 0 && (
                          <button
                            onClick={() => setNoListingsCompany(company)}
                            className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700 hover:bg-amber-200 transition-colors"
                          >
                            ⚠ No listings
                          </button>
                        )}
                        {company.isActive && company.urlVerified && (company.lastScrapeCount ?? 0) > 0 && company.lastScrapePaginated && !dismissedPagination.has(company.id) && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
                            <button onClick={() => setPaginationWarningCompany(company)} className="hover:underline">⚠ Partial</button>
                            <button onClick={() => setDismissedPagination((prev) => new Set(prev).add(company.id))} className="ml-0.5 text-amber-500 hover:text-amber-700" aria-label="Dismiss">×</button>
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-gray-400">
                      <span className="rounded bg-gray-100 px-1.5 py-0.5 font-medium text-gray-400">
                        {ATS_LABELS[company.atsType]}
                      </span>
                      <span
                        className="font-mono truncate text-gray-300"
                        title={company.slug}
                      >
                        {company.slug}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 pt-1">
                      {!company.urlVerified ? (
                        <button
                          onClick={() => {
                            const url = getCompanyBoardUrl(company);
                            if (url) window.open(url, "_blank", "noopener");
                            setEditing(company);
                          }}
                          className="text-sm font-medium text-amber-600 hover:text-amber-700 hover:underline"
                        >
                          ⚠ Check this URL
                        </button>
                      ) : (
                        <button
                          onClick={() => setEditing(company)}
                          className="text-sm text-indigo-600 hover:underline"
                        >
                          Edit
                        </button>
                      )}
                      <button
                        onClick={() => handleDelete(company.id)}
                        disabled={deleting === company.id}
                        className="text-sm text-red-500 hover:underline disabled:opacity-50"
                      >
                        {deleting === company.id ? "Deleting…" : "Delete"}
                      </button>
                      {(() => {
                        const url = getCompanyBoardUrl(company);
                        return url ? (
                          <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-gray-400 hover:text-indigo-600 transition-colors"
                            title="Open job board"
                          >
                            <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 6h3.5m0 0v3.5m0-3.5l-7 7" />
                              <path strokeLinecap="round" strokeLinejoin="round" d="M4 4h5M4 4v12h12v-5" />
                            </svg>
                          </a>
                        ) : null;
                      })()}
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
                  <th className="px-4 py-3 text-left font-medium text-gray-500">
                    Company
                  </th>
                  <th className="px-4 py-3 text-left font-medium text-gray-500">
                    ATS
                  </th>
                  <th className="px-4 py-3 text-left font-medium text-gray-500">
                    Slug
                  </th>
                  <th className="px-4 py-3 text-left font-medium text-gray-500">
                    Status
                  </th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {/* Tooltip 1: injected as first row above first company */}
                {tooltipStep === "url" && companies.length > 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 pt-3 pb-1">
                      <UrlTooltip
                        onDismiss={() => setTooltipStep("suggestions")}
                      />
                    </td>
                  </tr>
                )}
                {companies.map((company) => (
                  <React.Fragment key={company.id}>
                    <tr>
                      {editing?.id === company.id ? (
                        <td colSpan={5} className="px-4 py-4">
                          <CompanyForm
                            initial={editing}
                            onSuccess={handleUpdated}
                            onCancel={() => setEditing(null)}
                            saveLabel={
                              !editing.urlVerified ? "Looks good ✓" : undefined
                            }
                          />
                        </td>
                      ) : (
                        <>
                          <td className="px-4 py-3 font-medium text-gray-900">
                            {company.name}
                          </td>
                          <td className="px-4 py-3 text-gray-400">
                            {ATS_LABELS[company.atsType]}
                          </td>
                          <td className="max-w-xs px-4 py-3">
                            <span
                              className="block truncate font-mono text-gray-300 text-xs"
                              title={company.slug}
                            >
                              {company.slug}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                                  !company.isActive
                                    ? "bg-gray-100 text-gray-500"
                                    : !company.urlVerified
                                      ? "bg-amber-100 text-amber-700"
                                      : "bg-green-100 text-green-700"
                                }`}
                              >
                                {!company.isActive
                                  ? "Paused"
                                  : !company.urlVerified
                                    ? "Please review"
                                    : "Active"}
                              </span>
                              {company.isActive && company.urlVerified && company.lastScrapeCount === 0 && (
                                <button
                                  onClick={() => setNoListingsCompany(company)}
                                  className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700 hover:bg-amber-200 transition-colors"
                                >
                                  ⚠ No listings
                                </button>
                              )}
                              {company.isActive && company.urlVerified && (company.lastScrapeCount ?? 0) > 0 && company.lastScrapePaginated && !dismissedPagination.has(company.id) && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
                                  <button onClick={() => setPaginationWarningCompany(company)} className="hover:underline">⚠ Partial</button>
                                  <button onClick={() => setDismissedPagination((prev) => new Set(prev).add(company.id))} className="ml-0.5 text-amber-500 hover:text-amber-700" aria-label="Dismiss">×</button>
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-3">
                              {(() => {
                                const url = getCompanyBoardUrl(company);
                                return url ? (
                                  <a
                                    href={url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-gray-400 hover:text-indigo-600 transition-colors"
                                    title="Open job board"
                                  >
                                    <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
                                      <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 6h3.5m0 0v3.5m0-3.5l-7 7" />
                                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 4h5M4 4v12h12v-5" />
                                    </svg>
                                  </a>
                                ) : null;
                              })()}
                              {!company.urlVerified ? (
                                <button
                                  onClick={() => {
                                    const url = getCompanyBoardUrl(company);
                                    if (url) window.open(url, "_blank", "noopener");
                                    setEditing(company);
                                  }}
                                  className="font-medium text-amber-600 hover:text-amber-700 hover:underline"
                                >
                                  ⚠ Check this URL
                                </button>
                              ) : (
                                <button
                                  onClick={() => setEditing(company)}
                                  className="text-indigo-600 hover:underline"
                                >
                                  Edit
                                </button>
                              )}
                              <button
                                onClick={() => handleDelete(company.id)}
                                disabled={deleting === company.id}
                                className="text-red-500 hover:underline disabled:opacity-50"
                              >
                                {deleting === company.id ? "Deleting…" : "Delete"}
                              </button>
                            </div>
                          </td>
                        </>
                      )}
                    </tr>
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Next step */}
      {(() => {
        if (resumeCount > 0) return null;
        const ready = companies.some((c) => c.isActive && c.urlVerified);
        return (
          <div className="flex justify-end">
            {ready ? (
              <Link
                href="/resumes"
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors"
              >
                Next step: upload your resume →
              </Link>
            ) : (
              <div className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 border border-indigo-200 px-4 py-2 text-sm font-semibold text-indigo-400 cursor-not-allowed select-none">
                Next step: upload your resume
                <span className="text-xs font-normal text-indigo-300">
                  (verify a URL first)
                </span>
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}
