"use client";

import { useState } from "react";

export interface ErrorRow {
  id: string;
  ranAt: string;
  email: string | null;
  errorMessage: string;
}

export default function PipelineErrorsWidget({ initialRows }: { initialRows: ErrorRow[] }) {
  const [rows, setRows] = useState(initialRows);
  const [deleting, setDeleting] = useState<Set<string>>(new Set());

  async function deleteRow(id: string) {
    setDeleting((prev) => new Set(prev).add(id));
    try {
      await fetch(`/api/admin/digests/${id}`, { method: "DELETE" });
      setRows((prev) => prev.filter((r) => r.id !== id));
    } finally {
      setDeleting((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
        No errors in this period.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-black/5">
      <table className="min-w-full divide-y divide-gray-200 text-sm">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-4 py-3 text-left font-medium text-gray-500">Date</th>
            <th className="px-4 py-3 text-left font-medium text-gray-500">User</th>
            <th className="px-4 py-3 text-left font-medium text-gray-500">Error</th>
            <th className="px-4 py-3" />
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {rows.map((row) => (
            <tr key={row.id} className="hover:bg-gray-50">
              <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                {new Date(row.ranAt).toLocaleDateString("en-US", {
                  month: "short", day: "numeric", year: "numeric",
                  hour: "numeric", minute: "2-digit",
                })}
              </td>
              <td className="px-4 py-3 text-gray-600">{row.email ?? "—"}</td>
              <td className="px-4 py-3 text-red-600 max-w-md truncate" title={row.errorMessage}>
                {row.errorMessage}
              </td>
              <td className="px-4 py-3 text-right">
                <button
                  onClick={() => deleteRow(row.id)}
                  disabled={deleting.has(row.id)}
                  className="rounded border border-gray-200 px-2 py-0.5 text-xs font-medium text-gray-500 hover:border-red-300 hover:text-red-600 disabled:opacity-40"
                  title="Delete this error"
                >
                  {deleting.has(row.id) ? "…" : "Delete"}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
