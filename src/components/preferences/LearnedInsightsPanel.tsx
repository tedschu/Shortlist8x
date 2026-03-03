"use client";

import { useState } from "react";

interface Props {
  initialInsights: string | null | undefined;
  initialInsightsRefreshedAt: string | null;
}

function formatRefreshedAt(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function LearnedInsightsPanel({
  initialInsights,
  initialInsightsRefreshedAt,
}: Props) {
  const [insights, setInsights] = useState<string | null>(
    initialInsights ?? null,
  );
  const [refreshedAt, setRefreshedAt] = useState<string | null>(
    initialInsightsRefreshedAt,
  );
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  async function handleRefresh() {
    setStatus("loading");
    setError(null);
    try {
      const res = await fetch("/api/preferences/insights", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to generate insights");
        setStatus("error");
        return;
      }
      setInsights(data.insights);
      setRefreshedAt(data.insightsRefreshedAt ?? null);
      setStatus("idle");
    } catch (err) {
      setError(String(err));
      setStatus("error");
    }
  }

  return (
    <div className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-black/5 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-gray-900">
            Learned insights
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            The AI analyzes your job ratings to refine future scoring. Rate
            listings on any{" "}
            <a href="/digests" className="text-indigo-600 hover:underline">
              digest page
            </a>{" "}
            and we'll refresh insights (every 7 days) or do it manually here.
          </p>
        </div>
        <div className="flex flex-col items-end gap-1 flex-shrink-0">
          <button
            onClick={handleRefresh}
            disabled={status === "loading"}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors"
          >
            {status === "loading" ? "Analyzing…" : "Refresh insights"}
          </button>
          <p className="text-xs text-gray-400">
            {refreshedAt
              ? `Last refreshed: ${formatRefreshedAt(refreshedAt)}`
              : "Never refreshed"}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-md bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {insights ? (
        <div className="rounded-md bg-gray-50 border border-gray-200 px-4 py-3 text-sm text-gray-700 whitespace-pre-line leading-relaxed">
          {insights}
        </div>
      ) : (
        <p className="text-sm text-gray-400 italic">
          No insights yet. Rate some job listings and click "Refresh insights".
        </p>
      )}
    </div>
  );
}
