"use client";

import { useState, useMemo } from "react";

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

export default function ManualCompaniesWidget({ initialRows }: { initialRows: ManualRow[] }) {
  const [rows] = useState(initialRows);
  const [states, setStates] = useState<Record<string, RowState>>({});
  const [redetectingAll, setRedetectingAll] = useState(false);

  const [sortKey, setSortKey] = useState<SortKey>("userCount");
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

  function setRowState(slug: string, s: RowState) {
    setStates((prev) => ({ ...prev, [slug]: s }));
  }

  async function redetect(slug: string) {
    setRowState(slug, { status: "detecting" });
    try {
      const res = await fetch("/api/admin/redetect-manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRowState(slug, { status: "done", error: data.error ?? "Failed" });
      } else {
        setRowState(slug, { status: "done", result: data });
      }
    } catch {
      setRowState(slug, { status: "done", error: "Network error" });
    }
  }

  async function redetectAll() {
    setRedetectingAll(true);
    // Iterate all rows (not just the visible page) sequentially
    for (const row of rows) {
      const current = states[row.slug];
      if (current?.status === "done" && current.result?.changed) continue;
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

      <div className="overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-black/5">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>
                <SortTh label="URL / Slug" col="slug" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                <SortTh label="Users" col="userCount" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} align="right" />
                <SortTh label="First added" col="firstAdded" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                <th className="px-4 py-3 text-left font-medium text-gray-500 whitespace-nowrap">Status</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {visible.map((row) => {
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
