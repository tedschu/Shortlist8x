"use client";

import { useState, useEffect, useRef } from "react";
import type { Company } from "@/types";

// Derive a canonical URL from stored atsType + slug so the edit form pre-populates
function derivedUrl(company: Company): string {
  switch (company.atsType) {
    case "greenhouse":
      return `https://boards.greenhouse.io/${company.slug}`;
    case "lever":
      return `https://jobs.lever.co/${company.slug}`;
    case "ashby":
      return `https://jobs.ashbyhq.com/${company.slug}`;
    case "workable":
      return `https://apply.workable.com/${company.slug}`;
    case "recruitee":
      return `https://${company.slug}.recruitee.com`;
    case "rippling":
      return `https://ats.rippling.com/${company.slug}`;
    default:
      return company.slug; // workday and manual: slug IS the URL
  }
}

function FilterTipModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-base font-semibold text-gray-900">
          Get better results with a filtered URL
        </h3>
        <p className="mt-2 text-sm text-gray-600 leading-relaxed">
          There&apos;s nothing to configure here — just use the job board&apos;s
          own search filters before you copy the URL.
        </p>

        <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 space-y-1.5">
          <p className="text-xs font-semibold text-gray-700">How to do it</p>
          <ol className="space-y-1 text-xs text-gray-600 list-none">
            <li>
              <span className="font-medium text-gray-800">1.</span> Open the
              company&apos;s jobs page in your browser
            </li>
            <li>
              <span className="font-medium text-gray-800">2.</span> Use their
              filters to narrow by location, team, or seniority
            </li>
            <li>
              <span className="font-medium text-gray-800">3.</span> Copy the URL
              from your browser&apos;s address bar — it will already have the
              filters baked in
            </li>
            <li>
              <span className="font-medium text-gray-800">4.</span> Paste that
              URL here
            </li>
          </ol>
        </div>

        <div className="mt-3 space-y-2">
          <div className="rounded-lg border border-red-100 bg-red-50 px-4 py-3">
            <p className="text-xs font-semibold text-red-700 mb-1">
              Without filters
            </p>
            <p className="font-mono text-xs text-red-800 break-all">
              https://stripe.com/jobs
            </p>
            <p className="mt-1 text-xs text-red-700">
              Shortlist8x scrapes all 200+ open roles — many unrelated to what
              you&apos;re looking for.
            </p>
          </div>
          <div className="rounded-lg border border-green-100 bg-green-50 px-4 py-3">
            <p className="text-xs font-semibold text-green-700 mb-1">
              With filters applied on their site first
            </p>
            <p className="font-mono text-xs text-green-800 break-all">
              https://stripe.com/jobs?location=united-states&amp;teams=product
            </p>
            <p className="mt-1 text-xs text-green-700">
              Shortlist8x scrapes only US-based Product roles — a focused set
              the AI can score precisely.
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="mt-5 w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Got it
        </button>
      </div>
    </div>
  );
}

interface Props {
  initial?: Company;
  prefill?: { name: string; careersUrl: string };
  onSuccess: (company: Company) => void;
  onCancel?: () => void;
}

export default function CompanyForm({
  initial,
  prefill,
  onSuccess,
  onCancel,
}: Props) {
  const [name, setName] = useState(initial?.name ?? prefill?.name ?? "");
  const [careersUrl, setCareersUrl] = useState(
    initial ? derivedUrl(initial) : (prefill?.careersUrl ?? ""),
  );
  const didAutoDetect = useRef(false);
  const [isActive, setIsActive] = useState(initial?.isActive ?? true);
  const [showTip, setShowTip] = useState(false);

  // Populated after detect; pre-set when editing an existing company
  const [detected, setDetected] = useState<{
    atsType: string;
    slug: string;
    warning?: string;
  } | null>(initial ? { atsType: initial.atsType, slug: initial.slug } : null);
  const [detecting, setDetecting] = useState(false);
  const [detectError, setDetectError] = useState<string | null>(null);

  const [tested, setTested] = useState<{
    ok: boolean;
    jobCount?: number;
    blocked?: boolean;
    notFound?: boolean;
    error?: string;
  } | null>(null);
  const [testing, setTesting] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Auto-trigger detection when pre-filled from a suggestion
  useEffect(() => {
    if (prefill?.careersUrl && !didAutoDetect.current) {
      didAutoDetect.current = true;
      detectAts(prefill.careersUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function detectAts(url: string) {
    const trimmed = url.trim();
    if (!trimmed) return;
    setDetecting(true);
    setDetected(null);
    setDetectError(null);
    setTested(null);
    try {
      const res = await fetch("/api/companies/detect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDetectError(data.error ?? "Detection failed");
      } else {
        setDetected(data);
        // Auto-test all URLs so the user gets immediate meaningful feedback
        setTesting(true);
        setTested(null);
        try {
          const testRes = await fetch("/api/companies/test-slug", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ atsType: data.atsType, slug: data.slug }),
          });
          setTested(await testRes.json());
        } catch {
          setTested({ ok: false, error: "Network error" });
        } finally {
          setTesting(false);
        }
      }
    } catch {
      setDetectError("Network error — check your connection and try again");
    } finally {
      setDetecting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!detected) return;
    setError(null);
    setSaving(true);
    const apiUrl = initial ? `/api/companies/${initial.id}` : "/api/companies";
    const method = initial ? "PUT" : "POST";
    try {
      const res = await fetch(apiUrl, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          atsType: detected.atsType,
          slug: detected.slug,
          isActive,
          sourceUrl: careersUrl,
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error ?? "Something went wrong");
        return;
      }
      onSuccess(await res.json());
    } finally {
      setSaving(false);
    }
  }

  const submitLabel = saving
    ? "Saving…"
    : detecting
      ? "Detecting…"
      : initial
        ? "Save changes"
        : "Add company";
  const submitDisabled = saving || detecting || !detected;

  return (
    <>
      {showTip && <FilterTipModal onClose={() => setShowTip(false)} />}
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Company name */}
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Company name
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Stripe"
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        {/* Careers URL */}
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Careers page URL
          </label>
          <div className="mt-1 flex items-baseline gap-1.5">
            <p className="text-sm font-medium text-gray-700">
              Paste the URL (ideally) with your preferred filters already
              applied —{" "}
              <span className="text-indigo-600">
                location, team, or seniority.
              </span>
            </p>
            <button
              type="button"
              onClick={() => setShowTip(true)}
              className="shrink-0 text-xs text-indigo-500 hover:text-indigo-700 hover:underline whitespace-nowrap"
            >
              Why this matters →
            </button>
          </div>
          <input
            type="text"
            required
            value={careersUrl}
            onChange={(e) => {
              setCareersUrl(e.target.value);
              setDetected(null);
              setDetectError(null);
            }}
            onBlur={(e) => {
              if (e.target.value.trim() && !detected) detectAts(e.target.value);
            }}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData("text");
              if (pasted.trim()) {
                // run after state update so the input value is set
                setTimeout(() => detectAts(pasted), 0);
              }
            }}
            placeholder="https://stripe.com/jobs?location=united-states&teams=product"
            className="mt-1.5 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm font-mono shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />

          {(detecting || testing) && (
            <p className="mt-1.5 text-xs text-gray-400">Checking…</p>
          )}
          {!detecting && !testing && tested && (
            <div className="mt-1.5">
              {tested.ok && tested.jobCount === 0 && (() => {
                const looksLikeJobsPage = /\/(jobs?|careers?|positions?|openings?|roles?|vacancies?)(\/|$|\?)/i.test(careersUrl);
                return looksLikeJobsPage ? (
                  <p className="text-xs text-amber-700">
                    ⚠ This page is blocking our scraper. We&apos;re working on better support for it —{" "}
                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent("shortlist:open-feedback"))}
                      className="underline hover:text-amber-900"
                    >
                      share feedback
                    </button>
                    {" "}if you&apos;d like to see it prioritized.
                  </p>
                ) : (
                  <p className="text-xs text-amber-700">
                    ⚠ <strong>No job listings found.</strong> Please check that the URL points to a job listings page, not a culture or overview page. You can still add it if you&apos;d like to track this company for future openings.
                  </p>
                );
              })()}
              {tested.ok && !!tested.jobCount && tested.jobCount > 0 && (
                <div className="space-y-1">
                  <p className="text-xs text-green-700">
                    ✓ Found {tested.jobCount} open role{tested.jobCount === 1 ? "" : "s"}
                  </p>
                  {tested.jobCount > 50 && (
                    <p className="text-xs text-amber-700">
                      ⚠ That&apos;s a large number of listings. Consider applying filters for location or team on the company&apos;s site first, so we only score the roles most relevant to you.
                    </p>
                  )}
                </div>
              )}
              {tested.notFound && (
                <p className="text-xs text-amber-700">
                  ⚠ We couldn&apos;t find a jobs page at that URL — double-check it points to the actual job listings page, not a general careers overview.
                </p>
              )}
              {tested.blocked && (
                <p className="text-xs text-amber-700">
                  ⚠ This page is blocking our scraper. We&apos;re working on
                  better support for it —{" "}
                  <button
                    type="button"
                    onClick={() =>
                      window.dispatchEvent(
                        new CustomEvent("shortlist:open-feedback"),
                      )
                    }
                    className="underline hover:text-amber-900"
                  >
                    share feedback
                  </button>{" "}
                  if you&apos;d like to see it prioritized.
                </p>
              )}
              {!tested.ok && !tested.blocked && !tested.notFound && (
                <p className="text-xs text-red-600">
                  ✗ {tested.error && !/^(Error:\s*)?HTTP\s+\d+/i.test(tested.error)
                    ? tested.error
                    : "Could not reach this URL — check that it's correct and publicly accessible"}
                </p>
              )}
            </div>
          )}
          {detectError && (
            <p className="mt-1.5 text-xs text-red-600">{detectError}</p>
          )}
        </div>

        {/* Active toggle */}
        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="isActive"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
          />
          <label htmlFor="isActive" className="text-sm text-gray-700">
            Active (include in daily scrape)
          </label>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex gap-2">
          <button
            type="submit"
            disabled={submitDisabled}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {submitLabel}
          </button>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
          )}
        </div>
      </form>
    </>
  );
}
