"use client";

import { useState } from "react";

const PAGE_SIZE = 10;

export interface WarningRow {
  slug: string;
  name: string;
  atsType: string;
  userCount: number;
  lastScrapeWarning: string;
}

interface RedetectState {
  status: "idle" | "detecting" | "done";
  result?: { atsType: string; slug: string; changed: boolean; updated: number };
  error?: string;
}

const ATS_LABELS: Record<string, string> = {
  greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby",
  workday: "Workday", workable: "Workable", recruitee: "Recruitee",
  homerun: "Homerun", rippling: "Rippling", phenom: "Phenom",
  teamtailor: "Teamtailor", smartrecruiters: "SmartRecruiters",
  bamboohr: "BambooHR", breezy: "Breezy HR", manual: "Manual",
};

function shortUrl(slug: string): string {
  try {
    const u = new URL(slug.startsWith("http") ? slug : `https://${slug}`);
    return u.hostname + (u.pathname !== "/" ? u.pathname : "");
  } catch {
    return slug;
  }
}

export default function ScrapeWarningsWidget({ initialRows }: { initialRows: WarningRow[] }) {
  const [rows] = useState(initialRows);
  const [redetect, setRedetect] = useState<Record<string, RedetectState>>({});
  const [page, setPage] = useState(0);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  // Tracks the current effective slug per row — updated after a successful save+detect
  const [currentSlugs, setCurrentSlugs] = useState<Record<string, string>>({});

  function setRowRedetect(slug: string, s: RedetectState) {
    setRedetect((prev) => ({ ...prev, [slug]: s }));
  }

  function startEdit(slug: string) {
    setEditingSlug(slug);
    setEditValue(slug);
  }

  function cancelEdit() {
    setEditingSlug(null);
    setEditValue("");
  }

  async function saveEdit(oldSlug: string) {
    const newUrl = editValue.trim();
    if (!newUrl) { cancelEdit(); return; }
    cancelEdit();
    setRowRedetect(oldSlug, { status: "detecting" });
    try {
      const res = await fetch("/api/admin/redetect-manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: oldSlug, overrideUrl: newUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRowRedetect(oldSlug, { status: "done", error: data.error ?? "Failed" });
      } else {
        setRowRedetect(oldSlug, { status: "done", result: data });
        // If the slug changed, track the new effective slug so Re-detect uses it
        if (data.changed && data.slug && data.slug !== oldSlug) {
          setCurrentSlugs((prev) => ({ ...prev, [oldSlug]: data.slug }));
        }
      }
    } catch {
      setRowRedetect(oldSlug, { status: "done", error: "Network error" });
    }
  }

  async function redetectSlug(slug: string) {
    const effectiveSlug = currentSlugs[slug] ?? slug;
    setRowRedetect(slug, { status: "detecting" });
    try {
      const res = await fetch("/api/admin/redetect-manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: effectiveSlug }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRowRedetect(slug, { status: "done", error: data.error ?? "Failed" });
      } else {
        setRowRedetect(slug, { status: "done", result: data });
      }
    } catch {
      setRowRedetect(slug, { status: "done", error: "Network error" });
    }
  }

  const totalPages = Math.ceil(rows.length / PAGE_SIZE);
  const visible = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const from = rows.length === 0 ? 0 : page * PAGE_SIZE + 1;
  const to = Math.min((page + 1) * PAGE_SIZE, rows.length);

  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
        No scrape warnings — all companies returned results on last run.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-black/5">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200 text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left font-medium text-gray-500 whitespace-nowrap">Company</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500 whitespace-nowrap">ATS</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500 whitespace-nowrap">Warning</th>
              <th className="px-4 py-3 text-right font-medium text-gray-500 whitespace-nowrap">Users</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500 whitespace-nowrap">Result</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {visible.map((row) => {
              const rd = redetect[row.slug];
              return (
                <tr key={`${row.slug}-${row.atsType}`} className="hover:bg-gray-50">
                  <td className="px-4 py-3 max-w-xs">
                    <div className="font-medium text-gray-800 text-xs truncate" title={row.name}>
                      {row.name}
                    </div>
                    {editingSlug === row.slug ? (
                      <div className="flex items-center gap-1 mt-0.5">
                        <input
                          type="text"
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") saveEdit(row.slug);
                            if (e.key === "Escape") cancelEdit();
                          }}
                          className="w-48 rounded border border-indigo-300 px-1.5 py-0.5 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          autoFocus
                        />
                        <button onClick={() => saveEdit(row.slug)} className="text-indigo-600 hover:text-indigo-800 text-xs font-medium">Save & Detect</button>
                        <button onClick={cancelEdit} className="text-gray-400 hover:text-gray-600 text-xs">✕</button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1 mt-0.5">
                        <span className="font-mono text-xs text-gray-500 truncate" title={row.slug}>
                          {shortUrl(row.slug)}
                        </span>
                        <button
                          onClick={() => startEdit(row.slug)}
                          className="shrink-0 text-gray-300 hover:text-gray-500"
                          title="Edit URL"
                        >
                          ✎
                        </button>
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
                      {ATS_LABELS[row.atsType] ?? row.atsType}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-amber-700 max-w-sm">
                    <span className="line-clamp-2 cursor-help" title={row.lastScrapeWarning}>
                      {row.lastScrapeWarning}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
                      {row.userCount}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs max-w-xs">
                    {rd?.status === "detecting" && <span className="text-gray-400">Detecting…</span>}
                    {rd?.status === "done" && rd.result?.changed && (
                      <span className="text-green-700 font-medium">
                        → {rd.result.atsType} · {rd.result.slug !== row.slug ? rd.result.slug : "✓"}
                        {rd.result.updated > 0 && (
                          <span className="ml-1 text-gray-500">({rd.result.updated} updated)</span>
                        )}
                      </span>
                    )}
                    {rd?.status === "done" && rd.result && !rd.result.changed && (
                      <span className="text-gray-500">Still {ATS_LABELS[rd.result.atsType] ?? rd.result.atsType}</span>
                    )}
                    {rd?.status === "done" && rd.error && (
                      <span className="text-red-600">{rd.error}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button
                      onClick={() => redetectSlug(row.slug)}
                      disabled={rd?.status === "detecting"}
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
      {rows.length > PAGE_SIZE && (
        <div className="flex items-center justify-between border-t border-gray-100 px-4 py-3 text-xs text-gray-500">
          <span>Showing {from}–{to} of {rows.length}</span>
          <div className="flex gap-1.5">
            <button
              onClick={() => setPage((p) => p - 1)}
              disabled={page === 0}
              className="rounded border border-gray-300 px-2.5 py-1 font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              onClick={() => setPage((p) => p + 1)}
              disabled={page >= totalPages - 1}
              className="rounded border border-gray-300 px-2.5 py-1 font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
