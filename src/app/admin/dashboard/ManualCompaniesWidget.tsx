"use client";

import { useState } from "react";

export interface ManualRow {
  slug: string;
  userCount: number;
  firstAdded: Date;
}

interface RowState {
  status: "idle" | "detecting" | "done";
  result?: { atsType: string; slug: string; changed: boolean; updated: number };
  error?: string;
}

function shortUrl(slug: string): string {
  try {
    const u = new URL(slug.startsWith("http") ? slug : `https://${slug}`);
    return u.hostname + (u.pathname !== "/" ? u.pathname : "");
  } catch {
    return slug;
  }
}

export default function ManualCompaniesWidget({ initialRows }: { initialRows: ManualRow[] }) {
  const [rows] = useState(initialRows);
  const [states, setStates] = useState<Record<string, RowState>>({});
  const [redetectingAll, setRedetectingAll] = useState(false);

  function setState(slug: string, s: RowState) {
    setStates((prev) => ({ ...prev, [slug]: s }));
  }

  async function redetect(slug: string) {
    setState(slug, { status: "detecting" });
    try {
      const res = await fetch("/api/admin/redetect-manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug }),
      });
      const data = await res.json();
      if (!res.ok) {
        setState(slug, { status: "done", error: data.error ?? "Failed" });
      } else {
        setState(slug, { status: "done", result: data });
      }
    } catch {
      setState(slug, { status: "done", error: "Network error" });
    }
  }

  async function redetectAll() {
    setRedetectingAll(true);
    // Run sequentially so we don't hammer external URLs
    for (const row of rows) {
      const current = states[row.slug];
      if (current?.status === "done" && current.result?.changed) continue; // already upgraded
      await redetect(row.slug);
    }
    setRedetectingAll(false);
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
        No manual companies tracked yet.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-gray-500">
          {rows.length} unique slug{rows.length !== 1 ? "s" : ""} saved as manual — click Re-detect to check if a
          new scraper now covers it.
        </p>
        <button
          onClick={redetectAll}
          disabled={redetectingAll}
          className="rounded border border-gray-300 px-3 py-1 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40"
        >
          {redetectingAll ? "Re-detecting…" : "Re-detect all"}
        </button>
      </div>

      <div className="overflow-x-auto rounded-lg bg-white shadow-sm ring-1 ring-black/5">
        <table className="min-w-full divide-y divide-gray-200 text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left font-medium text-gray-500">URL / Slug</th>
              <th className="px-4 py-3 text-right font-medium text-gray-500">Users</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500">First added</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500">Status</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map((row) => {
              const s = states[row.slug];
              return (
                <tr key={row.slug} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono text-xs text-gray-700 max-w-xs truncate" title={row.slug}>
                    {shortUrl(row.slug)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
                      {row.userCount}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-500 whitespace-nowrap text-xs">
                    {new Date(row.firstAdded).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {!s && <span className="text-gray-400">—</span>}
                    {s?.status === "detecting" && (
                      <span className="text-gray-500">Detecting…</span>
                    )}
                    {s?.status === "done" && s.result?.changed && (
                      <span className="text-green-700 font-medium">
                        → {s.result.atsType} · {s.result.slug !== row.slug ? s.result.slug : "✓"}
                        {s.result.updated > 0 && (
                          <span className="ml-1 text-gray-500">({s.result.updated} updated)</span>
                        )}
                      </span>
                    )}
                    {s?.status === "done" && s.result && !s.result.changed && (
                      <span className="text-gray-500">Still manual</span>
                    )}
                    {s?.status === "done" && s.error && (
                      <span className="text-red-600">{s.error}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => redetect(row.slug)}
                      disabled={s?.status === "detecting" || redetectingAll}
                      className="rounded border border-gray-300 px-2 py-0.5 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40"
                    >
                      Re-detect
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
