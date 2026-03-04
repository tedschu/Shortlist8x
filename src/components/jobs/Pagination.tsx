import Link from "next/link";

interface Props {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  companyId?: number;
}

function href(companyId: number | undefined, p: number) {
  const params = new URLSearchParams();
  if (companyId) params.set("company", String(companyId));
  if (p > 1) params.set("page", String(p));
  const qs = params.toString();
  return `/jobs${qs ? `?${qs}` : ""}`;
}

export default function Pagination({ page, totalPages, total, pageSize, companyId }: Props) {
  if (totalPages <= 1) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  const pages: (number | "…")[] = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pages.push(i);
  } else {
    pages.push(1);
    if (page > 3) pages.push("…");
    for (let i = Math.max(2, page - 1); i <= Math.min(totalPages - 1, page + 1); i++) pages.push(i);
    if (page < totalPages - 2) pages.push("…");
    pages.push(totalPages);
  }

  return (
    <div className="flex items-center justify-between pt-2">
      <p className="text-sm text-gray-500">
        Showing {from}–{to} of {total}
      </p>
      <div className="flex items-center gap-1">
        {page > 1 && (
          <Link
            href={href(companyId, page - 1)}
            className="rounded-md border border-gray-200 px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50"
          >
            ← Prev
          </Link>
        )}
        {pages.map((p, i) =>
          p === "…" ? (
            <span key={`el-${i}`} className="px-2 text-gray-400">
              …
            </span>
          ) : (
            <Link
              key={p}
              href={href(companyId, p)}
              className={`rounded-md border px-3 py-1.5 text-sm ${
                p === page
                  ? "border-indigo-500 bg-indigo-50 font-semibold text-indigo-700"
                  : "border-gray-200 text-gray-600 hover:bg-gray-50"
              }`}
            >
              {p}
            </Link>
          )
        )}
        {page < totalPages && (
          <Link
            href={href(companyId, page + 1)}
            className="rounded-md border border-gray-200 px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50"
          >
            Next →
          </Link>
        )}
      </div>
    </div>
  );
}
