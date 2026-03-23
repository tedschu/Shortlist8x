"use client";

import { useState } from "react";
import type { HealthAgentReport } from "@/lib/agents/scraperHealthAgent";

const ACTION_COLORS = {
  updated:     "text-green-700",
  no_change:   "text-amber-700",
  empty_board: "text-gray-500",
  unknown:     "text-gray-500",
};

const ACTION_LABELS = {
  updated:     "✓ Auto-fixed",
  no_change:   "⚠ Needs review",
  empty_board: "— Empty board",
  unknown:     "? Unknown",
};

export default function ScraperHealthSummary({
  total,
  zeroRunFlagged,
  warned,
  lastRunAt,
}: {
  total: number;
  zeroRunFlagged: number;
  warned: number;
  lastRunAt: string | null;
}) {
  const [status, setStatus] = useState<"idle" | "running" | "done" | "error">("idle");
  const [report, setReport] = useState<HealthAgentReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const healthy = total - zeroRunFlagged - warned;
  const hasIssues = zeroRunFlagged > 0 || warned > 0;

  const lastRun = lastRunAt
    ? new Date(lastRunAt).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "Never";

  async function runAgent() {
    setStatus("running");
    setReport(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/run-health-agent", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Unknown error");
        setStatus("error");
      } else {
        setReport(data as HealthAgentReport);
        setStatus("done");
      }
    } catch (err) {
      setError(String(err));
      setStatus("error");
    }
  }

  return (
    <div className="mb-3 space-y-2">
      {/* Stats bar */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm">
        <span className="flex items-center gap-1.5">
          <span className={`inline-block h-2 w-2 rounded-full ${hasIssues ? "bg-amber-400" : "bg-green-500"}`} />
          <span className="font-medium text-gray-700">
            {hasIssues ? "Issues detected" : "All scrapers healthy"}
          </span>
        </span>

        <span className="text-gray-300">|</span>

        <span className="flex flex-col">
          <span className="font-medium text-gray-700">{total} <span className="font-normal text-gray-500">manual companies tracked</span></span>
        </span>

        {healthy > 0 && (
          <span className="flex flex-col">
            <span className="font-medium text-green-700">{healthy} healthy</span>
            <span className="text-xs text-gray-400">returned jobs last run</span>
          </span>
        )}

        {zeroRunFlagged > 0 && (
          <span className="flex flex-col">
            <span className="font-medium text-red-600">{zeroRunFlagged} zero-run{zeroRunFlagged !== 1 ? "s" : ""}</span>
            <span className="text-xs text-gray-400">no results 3+ consecutive runs</span>
          </span>
        )}

        {warned > 0 && (
          <span className="flex flex-col">
            <span className="font-medium text-amber-600">{warned} warning{warned !== 1 ? "s" : ""}</span>
            <span className="text-xs text-gray-400">scrape issue detected last run</span>
          </span>
        )}

        <span className="text-gray-300">|</span>

        {/* Run agent button + last run subtext */}
        <div className="ml-auto flex flex-col items-end gap-0.5">
          <button
            onClick={runAgent}
            disabled={status === "running"}
            className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {status === "running" ? (
              <span className="flex items-center gap-1.5">
                <svg className="h-3 w-3 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
                Running…
              </span>
            ) : "Run agent"}
          </button>
          <span className="text-xs text-gray-400">Last run: {lastRun}</span>
        </div>
      </div>

      {/* Agent results */}
      {status === "error" && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          Agent error: {error}
        </div>
      )}

      {status === "done" && report && (
        <div className="rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm">
          <div className="flex items-center justify-between mb-2">
            <p className="font-medium text-gray-800">
              Agent checked {report.companies.length} {report.companies.length !== 1 ? "companies" : "company"}
              {" "}— {report.totalFixed > 0
                ? <span className="text-green-700">{report.totalFixed} auto-fixed</span>
                : <span className="text-gray-500">0 auto-fixed</span>}
              {report.totalNeedsReview > 0 && (
                <span className="text-amber-700">, {report.totalNeedsReview} need review</span>
              )}
            </p>
            <button onClick={() => setStatus("idle")} className="text-xs text-gray-400 hover:text-gray-600">
              ✕
            </button>
          </div>

          {report.companies.length === 0 ? (
            <p className="text-gray-500 text-xs">No eligible companies found (all either healthy, recently checked, or non-manual).</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {report.companies.map((c) => (
                <div key={c.slug} className="py-2 flex items-start gap-3">
                  <span className={`shrink-0 text-xs font-semibold w-24 ${ACTION_COLORS[c.action]}`}>
                    {ACTION_LABELS[c.action]}
                  </span>
                  <div className="min-w-0">
                    <span className="font-medium text-gray-800 text-xs">{c.name}</span>
                    {c.newAtsType && (
                      <span className="ml-2 text-xs text-gray-500">
                        → <span className="font-medium text-gray-700">{c.newAtsType}/{c.newSlug}</span>
                        {c.usersAffected !== undefined && (
                          <span className="ml-1 text-gray-400">({c.usersAffected} user{c.usersAffected !== 1 ? "s" : ""} updated)</span>
                        )}
                      </span>
                    )}
                    <p className="text-xs text-gray-500 mt-0.5">{c.reasoning}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
