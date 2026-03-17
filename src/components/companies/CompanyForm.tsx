"use client";

import { useState, useEffect, useRef, useCallback } from "react";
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
    case "teamtailor":
      return `https://${company.slug}.teamtailor.com/jobs`;
    case "smartrecruiters":
      return `https://careers.smartrecruiters.com/${company.slug}`;
    case "bamboohr":
      return `https://${company.slug}.bamboohr.com/careers`;
    case "breezy":
      return `https://${company.slug}.breezy.hr`;
    case "icims":
      return `https://${company.slug}.icims.com/jobs/search`;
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
  saveLabel?: string;
}

export default function CompanyForm({
  initial,
  prefill,
  onSuccess,
  onCancel,
  saveLabel,
}: Props) {
  const [name, setName] = useState(initial?.name ?? prefill?.name ?? "");
  const [careersUrl, setCareersUrl] = useState(
    initial ? derivedUrl(initial) : (prefill?.careersUrl ?? ""),
  );
  const didAutoDetect = useRef(false);
  const [showTip, setShowTip] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(() => {
    if (!careersUrl) return;
    navigator.clipboard.writeText(careersUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }, [careersUrl]);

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
    suggestion?: { atsType: string; url: string };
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
          isActive: true,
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
        ? (saveLabel ?? "Save changes")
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
          <p className="mt-1 text-sm font-normal text-gray-500">
            Paste the URL (ideally) with your preferred filters already applied —{" "}
            <span className="text-indigo-600">location, team, or seniority.</span>{" "}
            <button
              type="button"
              onClick={() => setShowTip(true)}
              className="text-xs text-indigo-500 hover:text-indigo-700 hover:underline whitespace-nowrap"
            >
              Why this matters →
            </button>
          </p>
          <div className="relative mt-1.5">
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
                  setTimeout(() => detectAts(pasted), 0);
                }
              }}
              placeholder="https://stripe.com/jobs?location=united-states&teams=product"
              className={`block w-full rounded-md border border-gray-300 px-3 py-2 text-sm font-mono shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 ${careersUrl ? "pr-24" : ""}`}
            />
            {careersUrl && (
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                {/* Clear */}
                <button
                  type="button"
                  onClick={() => { setCareersUrl(""); setDetected(null); setDetectError(null); setTested(null); }}
                  title="Clear"
                  className="rounded p-1 text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
                >
                  <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                  </svg>
                </button>
                {/* Copy */}
                <button
                  type="button"
                  onClick={handleCopy}
                  title={copied ? "Copied!" : "Copy URL"}
                  className="rounded p-1 text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
                >
                  {copied ? (
                    <svg className="h-3.5 w-3.5 text-green-500" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                    </svg>
                  ) : (
                    <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                      <path d="M8 3a1 1 0 011-1h2a1 1 0 110 2H9a1 1 0 01-1-1z" />
                      <path d="M6 3a2 2 0 00-2 2v11a2 2 0 002 2h8a2 2 0 002-2V5a2 2 0 00-2-2 3 3 0 01-3 3H9a3 3 0 01-3-3z" />
                    </svg>
                  )}
                </button>
                {/* Visit */}
                <a
                  href={careersUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Open URL"
                  className="rounded p-1 text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
                >
                  <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M4.25 5.5a.75.75 0 00-.75.75v8.5c0 .414.336.75.75.75h8.5a.75.75 0 00.75-.75v-4a.75.75 0 011.5 0v4A2.25 2.25 0 0112.75 17h-8.5A2.25 2.25 0 012 14.75v-8.5A2.25 2.25 0 014.25 4h5a.75.75 0 010 1.5h-5z" clipRule="evenodd" />
                    <path fillRule="evenodd" d="M6.194 12.753a.75.75 0 001.06.053L16.5 4.44v2.81a.75.75 0 001.5 0v-4.5a.75.75 0 00-.75-.75h-4.5a.75.75 0 000 1.5h2.553l-9.056 8.194a.75.75 0 00-.053 1.06z" clipRule="evenodd" />
                  </svg>
                </a>
              </div>
            )}
          </div>

          {(detecting || testing) && (
            <p className="mt-1.5 text-xs text-gray-400">Checking…</p>
          )}
          {!detecting && !testing && tested && (
            <div className="mt-1.5 space-y-1.5">
              {tested.ok && !!tested.jobCount && tested.jobCount > 0 && (
                <>
                  <p className="text-xs text-green-700">
                    ✓ Found {tested.jobCount} open role{tested.jobCount === 1 ? "" : "s"}
                  </p>
                  {tested.jobCount > 50 && (
                    <p className="text-xs text-amber-700">
                      ⚠ That&apos;s a large number of listings. Consider applying filters for location or team on the company&apos;s site first, so we only score the roles most relevant to you.
                    </p>
                  )}
                </>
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
