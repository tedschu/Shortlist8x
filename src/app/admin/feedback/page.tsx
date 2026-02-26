import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import Link from "next/link";
import DeleteButton from "./DeleteButton";

const TYPE_LABELS: Record<string, string> = {
  bug: "Bug",
  feature: "Feature request",
  other: "Other",
};

const TYPE_COLORS: Record<string, string> = {
  bug: "bg-red-100 text-red-700",
  feature: "bg-indigo-100 text-indigo-700",
  other: "bg-gray-100 text-gray-600",
};

const DATE_RANGES = [
  { label: "All time", value: "" },
  { label: "Last 7 days", value: "7" },
  { label: "Last 30 days", value: "30" },
  { label: "Last 90 days", value: "90" },
];

const TYPE_FILTERS = [
  { label: "All", value: "" },
  { label: "Bugs", value: "bug" },
  { label: "Features", value: "feature" },
  { label: "Other", value: "other" },
];

type Props = { searchParams: Promise<{ type?: string; days?: string }> };

export default async function AdminFeedbackPage({ searchParams }: Props) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.isAdmin) redirect("/");

  const { type, days } = await searchParams;

  const since = days ? new Date(Date.now() - parseInt(days) * 86400000) : undefined;

  const feedbacks = await prisma.feedback.findMany({
    where: {
      ...(type ? { type } : {}),
      ...(since ? { createdAt: { gte: since } } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: { user: { select: { email: true, name: true } } },
  });

  function filterUrl(newType?: string, newDays?: string) {
    const params = new URLSearchParams();
    const t = newType !== undefined ? newType : (type ?? "");
    const d = newDays !== undefined ? newDays : (days ?? "");
    if (t) params.set("type", t);
    if (d) params.set("days", d);
    const qs = params.toString();
    return `/admin/feedback${qs ? `?${qs}` : ""}`;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Feedback</h1>
        <p className="mt-1 text-sm text-gray-500">{feedbacks.length} submission{feedbacks.length !== 1 ? "s" : ""}</p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-4">
        {/* Type filter */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-medium text-gray-500 mr-1">Type</span>
          {TYPE_FILTERS.map((f) => (
            <Link
              key={f.value}
              href={filterUrl(f.value, undefined)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                (type ?? "") === f.value
                  ? "bg-indigo-600 text-white"
                  : "bg-white text-gray-600 ring-1 ring-black/10 hover:bg-gray-50"
              }`}
            >
              {f.label}
            </Link>
          ))}
        </div>

        {/* Date range filter */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-medium text-gray-500 mr-1">Period</span>
          {DATE_RANGES.map((r) => (
            <Link
              key={r.value}
              href={filterUrl(undefined, r.value)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                (days ?? "") === r.value
                  ? "bg-indigo-600 text-white"
                  : "bg-white text-gray-600 ring-1 ring-black/10 hover:bg-gray-50"
              }`}
            >
              {r.label}
            </Link>
          ))}
        </div>
      </div>

      {feedbacks.length === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500">
          No feedback matching these filters.
        </div>
      ) : (
        <div className="space-y-3">
          {feedbacks.map((fb) => (
            <div key={fb.id} className="rounded-lg bg-white p-5 shadow-sm ring-1 ring-black/5 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${TYPE_COLORS[fb.type] ?? TYPE_COLORS.other}`}>
                    {TYPE_LABELS[fb.type] ?? fb.type}
                  </span>
                  <span className="text-xs text-gray-400">
                    {new Date(fb.createdAt).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-gray-400">
                    {fb.user?.email ?? fb.contact ?? "Anonymous"}
                  </span>
                  <DeleteButton id={fb.id} />
                </div>
              </div>
              <p className="text-sm text-gray-800 whitespace-pre-wrap">{fb.message}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
