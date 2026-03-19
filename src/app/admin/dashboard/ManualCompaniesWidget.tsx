"use client";

import { useState, useMemo } from "react";
import type { DiscoverResult } from "@/app/api/admin/discover-ats/route";

export interface ManualRow {
  slug: string;
  userCount: number;
  firstAdded: Date;
  lastScrapeWarning?: string | null;
}

interface HealthState {
  status: "idle" | "checking" | "done";
  ok?: boolean;
  jobCount?: number;
  blocked?: boolean;
  error?: string;
}

interface RedetectState {
  status: "idle" | "detecting" | "done";
  result?: { atsType: string; slug: string; changed: boolean; updated: number };
  error?: string;
}

interface DiscoverState {
  status: "idle" | "running" | "done";
  results?: DiscoverResult[];
  batchErrors?: string[];
  error?: string;
}

type SortKey = "slug" | "userCount" | "firstAdded";

const PAGE_SIZE = 10;

function shortUrl(slug: string): string {
  try {
    const u = new URL(slug.startsWith("http") ? slug : `https://${slug}`);
    return u.hostname + (u.pathname !== "/" ? u.pathname : "");
  } catch {
    return slug;
  }
}

function SortTh({
  label,
  col,
  sortKey,
  sortDir,
  onSort,
  align = "left",
}: {
  label: string;
  col: SortKey;
  sortKey: SortKey;
  sortDir: "asc" | "desc";
  onSort: (col: SortKey) => void;
  align?: "left" | "right";
}) {
  const active = sortKey === col;
  return (
    <th
      onClick={() => onSort(col)}
      className={`px-4 py-3 text-${align} font-medium text-gray-500 cursor-pointer select-none whitespace-nowrap hover:bg-gray-100`}
    >
      <span className={`inline-flex items-center gap-1 ${align === "right" ? "justify-end w-full" : ""}`}>
        {label}
        <span className={`text-xs ${active ? "text-indigo-500" : "text-gray-300"}`}>
          {active ? (sortDir === "asc" ? "↑" : "↓") : "↕"}
        </span>
      </span>
    </th>
  );
}

function HealthBadge({ h }: { h: HealthState }) {
  if (h.status === "idle") return <span className="text-gray-400">—</span>;
  if (h.status === "checking") return <span className="text-gray-400">Checking…</span>;
  if (h.ok && h.jobCount && h.jobCount > 0)
    return (
      <span className="inline-flex items-center gap-1 font-medium text-green-700">
        <span className="text-base leading-none">✓</span>
        {h.jobCount} job{h.jobCount === 1 ? "" : "s"}
      </span>
    );
  if (h.ok && h.jobCount === 0)
    return (
      <span className="inline-flex items-center gap-1 text-amber-700">
        <span className="text-base leading-none">⚠</span>
        No jobs found
      </span>
    );
  if (h.blocked)
    return (
      <span className="inline-flex items-center gap-1 text-red-600">
        <span className="text-base leading-none">✗</span>
        Blocked
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 text-red-600">
      <span className="text-base leading-none">✗</span>
      Error
    </span>
  );
}

function HealthDetail({ h }: { h: HealthState }) {
  if (h.status !== "done") return null;
  if (h.ok && (h.jobCount ?? 0) > 0) return null; // working — no detail needed
  if (h.ok && h.jobCount === 0)
    return <span className="text-amber-700">Page loads but no job listings detected</span>;
  if (h.blocked)
    return <span className="text-red-600">Scraper is blocked — needs a different approach</span>;
  return (
    <span className="text-red-600 truncate" title={h.error}>
      {h.error ?? "Could not reach URL"}
    </span>
  );
}

export default function ManualCompaniesWidget({ initialRows }: { initialRows: ManualRow[] }) {
  const [rows] = useState(initialRows);
  const [health, setHealth] = useState<Record<string, HealthState>>({});
  const [redetect, setRedetect] = useState<Record<string, RedetectState>>({});
  const [currentSlugs, setCurrentSlugs] = useState<Record<string, string>>({});
  const [checkingAll, setCheckingAll] = useState(false);
  const [redetectingAll, setRedetectingAll] = useState(false);
  const [discover, setDiscover] = useState<DiscoverState>({ status: "idle" });
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");

  const [sortKey, setSortKey] = useState<SortKey>("firstAdded");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(0);

  function handleSort(col: SortKey) {
    if (col === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(col);
      setSortDir("desc");
    }
    setPage(0);
  }

  const sorted = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      switch (sortKey) {
        case "slug":
          return dir * shortUrl(a.slug).localeCompare(shortUrl(b.slug));
        case "userCount":
          return dir * (a.userCount - b.userCount);
        case "firstAdded":
          return dir * (new Date(a.firstAdded).getTime() - new Date(b.firstAdded).getTime());
        default:
          return 0;
      }
    });
  }, [rows, sortKey, sortDir]);

  const totalPages = Math.ceil(sorted.length / PAGE_SIZE);
  const visible = sorted.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const from = sorted.length === 0 ? 0 : page * PAGE_SIZE + 1;
  const to = Math.min((page + 1) * PAGE_SIZE, sorted.length);

  function setRowHealth(slug: string, s: HealthState) {
    setHealth((prev) => ({ ...prev, [slug]: s }));
  }

  function setRowRedetect(slug: string, s: RedetectState) {
    setRedetect((prev) => ({ ...prev, [slug]: s }));
  }

  async function checkHealth(slug: string) {
    setRowHealth(slug, { status: "checking" });
    try {
      const res = await fetch("/api/companies/test-slug", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ atsType: "manual", slug }),
      });
      const data = await res.json();
      setRowHealth(slug, { status: "done", ...data });
    } catch {
      setRowHealth(slug, { status: "done", ok: false, error: "Network error" });
    }
  }

  async function checkAllHealth() {
    setCheckingAll(true);
    for (const row of rows) {
      await checkHealth(row.slug);
    }
    setCheckingAll(false);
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

  async function redetectAll() {
    setRedetectingAll(true);
    for (const row of rows) {
      const current = redetect[row.slug];
      if (current?.status === "done" && current.result?.changed) continue;
      await redetectSlug(row.slug);
    }
    setRedetectingAll(false);
  }

  async function runAiDiscover() {
    setDiscover({ status: "running" });
    try {
      const res = await fetch("/api/admin/discover-ats", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setDiscover({ status: "done", error: data.error ?? "Failed" });
      } else {
        setDiscover({ status: "done", results: data.results, batchErrors: data.batchErrors });
      }
    } catch {
      setDiscover({ status: "done", error: "Network error" });
    }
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
          {rows.length} unique slug{rows.length !== 1 ? "s" : ""} saved as manual. Check health to see
          which URLs are returning jobs; Re-detect to upgrade to a structured scraper.
        </p>
        <div className="flex gap-2">
          <button
            onClick={checkAllHealth}
            disabled={checkingAll || redetectingAll}
            className="rounded border border-gray-300 px-3 py-1 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40"
          >
            {checkingAll ? "Checking…" : "Check all"}
          </button>
          <button
            onClick={redetectAll}
            disabled={redetectingAll || checkingAll}
            className="rounded border border-gray-300 px-3 py-1 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40"
          >
            {redetectingAll ? "Re-detecting…" : "Re-detect all"}
          </button>
          <button
            onClick={runAiDiscover}
            disabled={discover.status === "running" || checkingAll || redetectingAll}
            className="rounded border border-indigo-300 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-40"
          >
            {discover.status === "running" ? "AI discovering…" : "AI discover"}
          </button>
        </div>
      </div>

      {/* AI discover results */}
      {discover.status === "done" && (
        <div className="rounded-lg border border-gray-200 bg-white p-4 text-xs space-y-3">
          {discover.error && (
            <p className="text-red-600 font-medium">{discover.error}</p>
          )}
          {(discover.batchErrors ?? []).length > 0 && (
            <div className="space-y-1">
              <p className="font-medium text-red-700">AI call errors:</p>
              {discover.batchErrors!.map((e, i) => (
                <p key={i} className="text-red-600 font-mono">{e}</p>
              ))}
            </div>
          )}
          {!discover.error && (discover.results ?? []).length === 0 && (discover.batchErrors ?? []).length === 0 && (
            <p className="text-gray-500">No ATS boards identified by AI for current manual companies.</p>
          )}
          {(discover.results ?? []).length > 0 && (
            <div className="space-y-1.5">
              <p className="font-medium text-gray-700">
                AI discovery results — {discover.results!.filter((r) => r.verified).length} verified and updated
              </p>
              {discover.results!.map((r) => (
                <div key={r.originalSlug} className="flex items-center gap-2">
                  <span className="font-medium text-gray-800 w-40 truncate" title={r.name}>{r.name}</span>
                  {r.verified ? (
                    <span className="text-green-700">
                      ✓ → {r.atsType} · {r.newSlug}
                      {r.updated > 0 && <span className="ml-1 text-gray-500">({r.updated} updated)</span>}
                    </span>
                  ) : (
                    <span className="text-amber-700">
                      ⚠ AI suggested {r.atsType} · {r.newSlug} — not verified (0 jobs or API error)
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-black/5">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>
                <SortTh label="URL / Slug" col="slug" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                <SortTh label="Users" col="userCount" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} align="right" />
                <SortTh label="First added" col="firstAdded" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                <th className="px-4 py-3 text-left font-medium text-gray-500 whitespace-nowrap">Last Scrape</th>
                <th className="px-4 py-3 text-left font-medium text-gray-500 whitespace-nowrap">Status</th>
                <th className="px-4 py-3 text-left font-medium text-gray-500 whitespace-nowrap">Details</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {visible.map((row) => {
                const h = health[row.slug] ?? { status: "idle" };
                const rd = redetect[row.slug];
                return (
                  <tr key={row.slug} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono text-xs text-gray-700 max-w-xs">
                      {editingSlug === row.slug ? (
                        <div className="flex items-center gap-1">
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
                        <div className="flex items-center gap-1.5 truncate" title={row.slug}>
                          <span className="truncate">{shortUrl(row.slug)}</span>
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
                    <td className="px-4 py-3 text-xs max-w-xs">
                      {row.lastScrapeWarning ? (
                        <span
                          className="inline-flex items-center gap-1 text-amber-700 cursor-help"
                          title={row.lastScrapeWarning}
                        >
                          <span className="text-base leading-none">⚠</span>
                          Warning
                        </span>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      <HealthBadge h={h} />
                    </td>
                    <td className="px-4 py-3 text-xs max-w-xs">
                      <HealthDetail h={h} />
                      {/* Re-detect result shown inline here if done */}
                      {rd?.status === "done" && rd.result?.changed && (
                        <span className="text-green-700 font-medium">
                          → {rd.result.atsType} · {rd.result.slug !== row.slug ? rd.result.slug : "✓"}
                          {rd.result.updated > 0 && (
                            <span className="ml-1 text-gray-500">({rd.result.updated} updated)</span>
                          )}
                        </span>
                      )}
                      {rd?.status === "done" && rd.result && !rd.result.changed && (
                        <span className="text-gray-500">Still manual</span>
                      )}
                      {rd?.status === "done" && rd.error && (
                        <span className="text-red-600">{rd.error}</span>
                      )}
                      {rd?.status === "detecting" && (
                        <span className="text-gray-400">Detecting…</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => checkHealth(row.slug)}
                          disabled={h.status === "checking" || checkingAll || redetectingAll}
                          className="rounded border border-gray-300 px-2 py-0.5 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40"
                        >
                          Check
                        </button>
                        <button
                          onClick={() => redetectSlug(row.slug)}
                          disabled={rd?.status === "detecting" || redetectingAll || checkingAll}
                          className="rounded border border-gray-300 px-2 py-0.5 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40"
                        >
                          Re-detect
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {sorted.length > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-gray-100 px-4 py-3 text-xs text-gray-500">
            <span>Showing {from}–{to} of {sorted.length}</span>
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
    </div>
  );
}
