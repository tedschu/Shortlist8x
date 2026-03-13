"use client";

import { useState, useMemo } from "react";

export interface UserRow {
  id: string;
  name: string | null;
  email: string;
  createdAt: string;
  lastLoginAt: string | null;
  loginCount: number;
  digestCount: number;
  companyCount: number;
}

type SortKey = "name" | "createdAt" | "lastLoginAt" | "loginCount" | "digestCount" | "companyCount";

const PAGE_SIZE = 10;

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

export default function UsersTable({ initialRows }: { initialRows: UserRow[] }) {
  const [sortKey, setSortKey] = useState<SortKey>("createdAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(0);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());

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
    return [...initialRows].sort((a, b) => {
      switch (sortKey) {
        case "name":
          return dir * a.email.localeCompare(b.email);
        case "createdAt":
          return dir * (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
        case "lastLoginAt":
          // nulls always sort last regardless of direction
          if (!a.lastLoginAt && !b.lastLoginAt) return 0;
          if (!a.lastLoginAt) return 1;
          if (!b.lastLoginAt) return -1;
          return dir * (new Date(a.lastLoginAt).getTime() - new Date(b.lastLoginAt).getTime());
        case "loginCount":
          return dir * (a.loginCount - b.loginCount);
        case "digestCount":
          return dir * (a.digestCount - b.digestCount);
        case "companyCount":
          return dir * (a.companyCount - b.companyCount);
        default:
          return 0;
      }
    });
  }, [initialRows, sortKey, sortDir]);

  const totalPages = Math.ceil(sorted.length / PAGE_SIZE);
  const visible = sorted.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const from = sorted.length === 0 ? 0 : page * PAGE_SIZE + 1;
  const to = Math.min((page + 1) * PAGE_SIZE, sorted.length);

  return (
    <div className="overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-black/5">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200 text-sm">
          <thead className="bg-gray-50">
            <tr>
              <SortTh label="User" col="name" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
              <SortTh label="Signed up" col="createdAt" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
              <SortTh label="Last login" col="lastLoginAt" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
              <SortTh label="Logins" col="loginCount" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} align="right" />
              <SortTh label="Digests" col="digestCount" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} align="right" />
              <SortTh label="Companies" col="companyCount" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} align="right" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {visible.map((u) => (
              <tr key={u.id} className="hover:bg-gray-50">
                <td className="px-4 py-3">
                  <p className="font-medium text-gray-900">{u.name ?? "—"}</p>
                  <p className="text-xs text-gray-400 flex items-center gap-1">
                    {(() => {
                      const atIdx = u.email.indexOf("@");
                      const local = atIdx >= 0 ? u.email.slice(0, atIdx) : u.email;
                      const domain = atIdx >= 0 ? u.email.slice(atIdx) : "";
                      const isRevealed = revealed.has(u.id);
                      return (
                        <>
                          <span className={isRevealed ? undefined : "[filter:blur(3px)] select-none"}>{local}</span>
                          <span>{domain}</span>
                          <button
                            onClick={() => setRevealed((prev) => {
                              const next = new Set(prev);
                              isRevealed ? next.delete(u.id) : next.add(u.id);
                              return next;
                            })}
                            className="ml-0.5 text-gray-300 hover:text-gray-500 transition-colors"
                            title={isRevealed ? "Hide" : "Reveal"}
                          >
                            {isRevealed ? "○" : "●"}
                          </button>
                        </>
                      );
                    })()}
                  </p>
                </td>
                <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                  {new Date(u.createdAt).toLocaleDateString("en-US", {
                    month: "short", day: "numeric", year: "numeric",
                  })}
                </td>
                <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                  {u.lastLoginAt
                    ? new Date(u.lastLoginAt).toLocaleDateString("en-US", {
                        month: "short", day: "numeric", year: "numeric",
                        hour: "numeric", minute: "2-digit",
                      })
                    : <span className="text-gray-400">Never</span>}
                </td>
                <td className="px-4 py-3 text-right text-gray-600">{u.loginCount}</td>
                <td className="px-4 py-3 text-right text-gray-600">{u.digestCount}</td>
                <td className="px-4 py-3 text-right text-gray-600">{u.companyCount}</td>
              </tr>
            ))}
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
  );
}
