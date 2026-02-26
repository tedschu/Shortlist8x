import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";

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

export default async function AdminFeedbackPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.isAdmin) redirect("/");

  const feedbacks = await prisma.feedback.findMany({
    orderBy: { createdAt: "desc" },
    include: { user: { select: { email: true, name: true } } },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Feedback</h1>
        <p className="mt-1 text-sm text-gray-500">{feedbacks.length} submission{feedbacks.length !== 1 ? "s" : ""}</p>
      </div>

      {feedbacks.length === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500">
          No feedback yet.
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
                <span className="text-xs text-gray-400">
                  {fb.user?.email ?? fb.contact ?? "Anonymous"}
                </span>
              </div>
              <p className="text-sm text-gray-800 whitespace-pre-wrap">{fb.message}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
