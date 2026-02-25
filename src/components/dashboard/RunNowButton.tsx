"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Status = "idle" | "running" | "success" | "error";

interface RunResult {
  digestId: number;
  scraped: number;
  filtered: number;
  scored: number;
  emailSent: boolean;
  scrapeErrors: { company: string; error: string }[];
  scorerErrors: string[];
}

export default function RunNowButton() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RunResult | null>(null);
  const router = useRouter();

  async function handleRun() {
    if (status === "running") return;
    setStatus("running");
    setError(null);
    setResult(null);

    try {
      const res = await fetch("/api/pipeline/run", { method: "POST" });
      const data = await res.json();

      if (!res.ok) {
        setStatus("error");
        setError(data.error ?? "Pipeline failed");
        return;
      }

      setStatus("success");
      setResult(data);
      router.refresh();
    } catch (err) {
      setStatus("error");
      setError(String(err));
    }
  }

  return (
    <div className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-black/5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Run pipeline now</h2>
          <p className="mt-1 text-sm text-gray-500">
            Scrape all active companies, AI-rank new jobs, and send the digest email.
          </p>
        </div>
        <button
          onClick={handleRun}
          disabled={status === "running"}
          className={`flex-shrink-0 rounded-lg px-5 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-50 ${
            status === "running"
              ? "bg-gray-400 cursor-not-allowed"
              : "bg-indigo-600 hover:bg-indigo-700"
          }`}
        >
          {status === "running" ? (
            <span className="flex items-center gap-2">
              <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
              Running…
            </span>
          ) : (
            "Run Now"
          )}
        </button>
      </div>

      {status === "success" && result && (
        <div className="mt-4 rounded-md bg-green-50 px-4 py-3 text-sm text-green-800 space-y-1">
          <p className="font-medium">
            Done — Digest #{result.digestId} · {result.scraped} scraped · {result.filtered} pre-filtered · {result.scored} scored · email {result.emailSent ? "sent" : "not sent"}
          </p>
          {result.scrapeErrors.length > 0 && (
            <div className="mt-2 space-y-1 border-t border-green-200 pt-2">
              <p className="font-medium text-amber-700">Scrape errors ({result.scrapeErrors.length}):</p>
              {result.scrapeErrors.map(({ company, error: err }) => (
                <p key={company} className="text-amber-700">
                  <span className="font-medium">{company}:</span> {err}
                </p>
              ))}
            </div>
          )}
          {result.scorerErrors.length > 0 && (
            <div className="mt-2 space-y-1 border-t border-green-200 pt-2">
              <p className="font-medium text-amber-700">Scorer errors ({result.scorerErrors.length}):</p>
              {result.scorerErrors.map((err, i) => (
                <p key={i} className="text-amber-700">{err}</p>
              ))}
            </div>
          )}
        </div>
      )}

      {status === "error" && error && (
        <div className="mt-4 rounded-md bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}
    </div>
  );
}
