"use client";

import { useState } from "react";
import type { Company } from "@/types";

const ATS_LABELS: Record<string, string> = {
  greenhouse: "Greenhouse",
  lever: "Lever",
  ashby: "Ashby",
  workday: "Workday",
  workable: "Workable",
  recruitee: "Recruitee",
  manual: "Manual",
};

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
    default:
      return company.slug; // workday and manual: slug IS the URL
  }
}

interface Props {
  initial?: Company;
  onSuccess: (company: Company) => void;
  onCancel?: () => void;
}

export default function CompanyForm({ initial, onSuccess, onCancel }: Props) {
  const [name, setName] = useState(initial?.name ?? "");
  const [careersUrl, setCareersUrl] = useState(
    initial ? derivedUrl(initial) : "",
  );
  const [isActive, setIsActive] = useState(initial?.isActive ?? true);

  // Populated after a detect call; pre-set when editing an existing company
  const [detected, setDetected] = useState<{
    atsType: string;
    slug: string;
    warning?: string;
  } | null>(initial ? { atsType: initial.atsType, slug: initial.slug } : null);
  const [detecting, setDetecting] = useState(false);
  const [detectError, setDetectError] = useState<string | null>(null);

  const [tested, setTested] = useState<{ ok: boolean; jobCount?: number; error?: string } | null>(null);
  const [testing, setTesting] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function testSlug() {
    if (!detected || detected.atsType === "manual") return; // manual has no testable API endpoint
    setTesting(true);
    setTested(null);
    try {
      const res = await fetch("/api/companies/test-slug", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ atsType: detected.atsType, slug: detected.slug }),
      });
      const data = await res.json();
      setTested(data);
    } catch {
      setTested({ ok: false, error: "Network error" });
    } finally {
      setTesting(false);
    }
  }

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
      }
    } catch {
      setDetectError("Network error — check your connection and try again");
    } finally {
      setDetecting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!detected) {
      setError(
        "Detect the ATS before saving — enter a careers URL above and click Detect.",
      );
      return;
    }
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

  return (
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

      {/* Careers URL + auto-detect */}
      <div>
        <label className="block text-sm font-medium text-gray-700">
          Careers page URL
        </label>
        <p className="mt-0.5 text-xs text-gray-400">
          Paste the company&apos;s jobs page. It's recommended to paste the URL
          with relevant search filters already applied (e.g.{" "}
          <span className="font-mono">?place=chicago&amp;titles=product</span>).
        </p>
        <div className="mt-1 flex gap-2">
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
            placeholder="https://stripe.com/jobs?location=us  (tip: filter by location or team first if the site allows it)"
            className="block flex-1 rounded-md border border-gray-300 px-3 py-2 text-sm font-mono shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
          <button
            type="button"
            onClick={() => detectAts(careersUrl)}
            disabled={!careersUrl.trim() || detecting}
            className="flex-shrink-0 rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
          >
            {detecting ? "Detecting…" : "Detect"}
          </button>
        </div>

        {detected && !detected.warning && (
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <p className="flex items-center gap-1.5 text-xs text-green-700">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-green-100">
                ✓
              </span>
              <span>
                <strong>
                  {ATS_LABELS[detected.atsType] ?? detected.atsType}
                </strong>
                {" · "}
                <span className="font-mono">{detected.slug}</span>
              </span>
            </p>
            <button
              type="button"
              onClick={testSlug}
              disabled={testing}
              className="rounded border border-gray-300 px-2 py-0.5 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40"
            >
              {testing ? "Testing…" : "Test"}
            </button>
            {tested && tested.ok && (
              <span className="text-xs text-green-700">
                ✓ Found {tested.jobCount} job{tested.jobCount === 1 ? "" : "s"}
              </span>
            )}
            {tested && !tested.ok && (
              <span className="text-xs text-red-600">
                ✗ {tested.error ?? "No jobs found — check slug"}
              </span>
            )}
          </div>
        )}
        {detected?.warning && (
          <p className="mt-1.5 text-xs text-amber-700">⚠ {detected.warning}</p>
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
          disabled={saving || !detected}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {saving ? "Saving…" : initial ? "Save changes" : "Add company"}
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
  );
}
