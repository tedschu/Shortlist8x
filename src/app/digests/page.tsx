import Link from "next/link";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export default async function DigestsPage() {
  const session = await getServerSession(authOptions);
  const userId = session!.user!.id;
  const digests = await prisma.digest.findMany({
    where: { userId },
    orderBy: { ranAt: "desc" },
    take: 50,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Digests</h1>
        <p className="mt-1 text-sm text-gray-500">History of all your job digests.</p>
      </div>

      {digests.length === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500">
          No digests yet. Run the pipeline from the Dashboard to get started.
        </div>
      ) : (
        <>
          {/* ── Mobile card list ── */}
          <div className="sm:hidden space-y-3">
          <div className="rounded-md bg-gray-50 px-4 py-3 text-xs text-gray-500 space-y-1 ring-1 ring-black/5">
            <p><span className="font-medium text-gray-700">Scraped</span> — total listings found across your companies</p>
            <p><span className="font-medium text-gray-700">Filtered</span> — new listings auto-excluded before scoring (wrong location, role type, etc.)</p>
            <p><span className="font-medium text-gray-700">Scored</span> — new listings sent to AI for relevance ranking</p>
          </div>
            {digests.map((digest) => (
              <div key={digest.id} className="rounded-lg bg-white p-4 shadow-sm ring-1 ring-black/5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium text-gray-900 text-sm">
                    {new Date(digest.ranAt).toLocaleDateString("en-US", {
                      month: "short", day: "numeric", year: "numeric",
                      hour: "numeric", minute: "2-digit",
                    })}
                  </p>
                  {digest.errorMessage ? (
                    <span className="text-xs text-red-500 shrink-0" title={digest.errorMessage}>Error</span>
                  ) : (
                    <span className="text-xs text-green-600 shrink-0">OK</span>
                  )}
                </div>
                <div className="flex gap-4 text-xs text-gray-500">
                  <span><span className="font-medium text-gray-700">{digest.totalScraped}</span> scraped</span>
                  <span><span className="font-medium text-gray-700">{digest.totalFiltered}</span> filtered</span>
                  <span><span className="font-medium text-gray-700">{digest.totalScored}</span> scored</span>
                  <span>{digest.emailSentAt ? <span className="text-green-600">email sent</span> : <span className="text-gray-400">no email</span>}</span>
                </div>
                <Link href={`/digests/${digest.id}`} className="text-xs text-indigo-600 hover:underline">
                  View digest →
                </Link>
              </div>
            ))}
          </div>

          {/* ── Desktop table ── */}
          <div className="hidden sm:block overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-black/5">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-gray-500">Date</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-500">
                    Scraped
                    <span className="block font-normal text-xs text-gray-400 mt-0.5">total listings found</span>
                  </th>
                  <th className="px-4 py-3 text-left font-medium text-gray-500">
                    Filtered
                    <span className="block font-normal text-xs text-gray-400 mt-0.5">auto-excluded before scoring</span>
                  </th>
                  <th className="px-4 py-3 text-left font-medium text-gray-500">
                    Scored
                    <span className="block font-normal text-xs text-gray-400 mt-0.5">AI-ranked for your resume</span>
                  </th>
                  <th className="px-4 py-3 text-left font-medium text-gray-500">Email</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-500">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {digests.map((digest) => (
                  <tr key={digest.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-gray-900">
                      {new Date(digest.ranAt).toLocaleDateString("en-US", {
                        month: "short", day: "numeric", year: "numeric",
                        hour: "numeric", minute: "2-digit",
                      })}
                    </td>
                    <td className="px-4 py-3 text-gray-600">{digest.totalScraped}</td>
                    <td className="px-4 py-3 text-gray-600">{digest.totalFiltered}</td>
                    <td className="px-4 py-3 text-gray-600">{digest.totalScored}</td>
                    <td className="px-4 py-3">
                      {digest.emailSentAt ? (
                        <span className="text-green-600 text-xs">Sent</span>
                      ) : (
                        <span className="text-gray-400 text-xs">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {digest.errorMessage ? (
                        <span className="text-red-500 text-xs truncate max-w-[160px] block" title={digest.errorMessage}>Error</span>
                      ) : (
                        <span className="text-green-600 text-xs">OK</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Link href={`/digests/${digest.id}`} className="text-indigo-600 hover:underline text-xs">
                        View →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
