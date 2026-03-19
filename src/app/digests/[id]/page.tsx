import Link from "next/link";
import { notFound } from "next/navigation";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { MIN_RELEVANCE_SCORE } from "@/lib/constants";
import RatingButtons from "@/components/digests/RatingButtons";
import type { CompanyStat } from "@/types";
import SetupPageBadge from "@/components/setup/SetupPageBadge";
import { computeSetupScore } from "@/lib/setupScore";

function linkedInConnectionsUrl(companyName: string): string {
  return `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(companyName)}&network=%5B%22F%22%2C%22S%22%5D`;
}

function formatFound(date: Date): string {
  const d = new Date(date);
  if (isNaN(d.getTime())) return "—";
  const diffDays = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (diffDays === 0) return "today";
  if (diffDays === 1) return "yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

type Params = { params: Promise<{ id: string }> };

export default async function DigestDetailPage({ params }: Params) {
  const session = await getServerSession(authOptions);
  const userId = session!.user!.id;
  const { id } = await params;

  const [digest, companyCount, resumeCount, ratedJobCount, prefs] = await Promise.all([
    prisma.digest.findFirst({
      where: { id: parseInt(id), userId },
      include: {
        digestJobs: {
          include: { job: { include: { company: true } } },
          orderBy: { relevanceScore: "desc" },
        },
      },
    }),
    prisma.company.count({ where: { isActive: true, userId } }),
    prisma.resume.count({ where: { userId } }),
    prisma.digestJob.count({ where: { digest: { userId }, rating: { not: null } } }),
    prisma.preferences.findUnique({ where: { userId } }),
  ]);

  if (!digest) notFound();

  const targetRoles = prefs ? JSON.parse(prefs.targetRoles) : [];
  const seniorityLevels = prefs ? JSON.parse(prefs.seniorityLevels) : [];
  const keywords = prefs ? JSON.parse(prefs.keywords) : [];

  const score = computeSetupScore({
    resumeCount,
    companyCount,
    targetRoles,
    seniorityLevels,
    keywords,
    scheduleEnabled: prefs?.scheduleEnabled ?? false,
    ratedJobCount,
  });

  const qualified = digest.digestJobs.filter((dj) => dj.relevanceScore >= MIN_RELEVANCE_SCORE);
  const unqualified = digest.digestJobs.filter((dj) => dj.relevanceScore < MIN_RELEVANCE_SCORE);
  const companyStats: CompanyStat[] = JSON.parse(digest.companyStats || "[]");

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/digests" className="text-sm text-gray-500 hover:underline">
          ← Digests
        </Link>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Here&apos;s your daily digest
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            {new Date(digest.ranAt).toLocaleDateString("en-US", {
              weekday: "long",
              month: "long",
              day: "numeric",
              year: "numeric",
              hour: "numeric",
              minute: "2-digit",
            })}
          </p>
        </div>
        <SetupPageBadge
          score={score}
          earned={score.ratings >= 10}
          hint="Rate 5+ jobs to earn 10% of your setup score"
          doneText="5+ jobs rated ✓"
          congratsText="Rating score earned! AI insights will now auto-refresh weekly."
          nextHref="/preferences"
          nextLabel="View preferences →"
        />
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { label: "Scraped", value: digest.totalScraped },
          { label: "Pre-filtered", value: digest.totalFiltered },
          { label: "AI-scored", value: digest.totalScored },
          { label: "Emailed", value: qualified.length },
        ].map(({ label, value }) => (
          <div key={label} className="rounded-lg bg-white p-4 shadow-sm ring-1 ring-black/5">
            <p className="text-xs text-gray-500">{label}</p>
            <p className="mt-0.5 text-xl font-semibold text-gray-900">{value}</p>
          </div>
        ))}
      </div>

      {companyStats.length > 0 && (
        <details className="rounded-lg bg-white shadow-sm ring-1 ring-black/5">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-gray-600 hover:bg-gray-50">
            Company breakdown ({companyStats.length} tracked)
          </summary>
          <div className="divide-y divide-gray-50">
            {[...companyStats]
              .sort((a, b) => b.scraped - a.scraped)
              .map((cs) => (
                <div key={cs.companyId} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="flex-1 text-gray-800">{cs.companyName}</span>
                  <span className="text-gray-400">{cs.scraped} scraped</span>
                  <span className={`w-16 text-right font-medium ${cs.newJobs > 0 ? "text-green-700" : "text-gray-300"}`}>
                    {cs.newJobs > 0 ? `+${cs.newJobs} new` : "no new"}
                  </span>
                  {cs.error && (
                    <span className="text-xs text-red-500" title={cs.error}>⚠ error</span>
                  )}
                </div>
              ))}
          </div>
        </details>
      )}

      <div className="rounded-md border border-indigo-100 bg-indigo-50 px-4 py-3 text-sm text-indigo-800">
        Rate each listing below — your feedback trains the AI to score future digests more accurately.
        Insights are visible in{" "}
        <Link href="/preferences" className="font-medium underline underline-offset-2">
          Preferences
        </Link>
        .
      </div>

      {digest.errorMessage && (
        <div className="rounded-md bg-red-50 p-4 text-sm text-red-800">
          <strong>Error:</strong> {digest.errorMessage}
        </div>
      )}

      {qualified.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-base font-semibold text-gray-900">
            Included in email ({qualified.length})
          </h2>
          <div className="space-y-2">
            {qualified.map((dj) => (
              <div
                key={dj.id}
                className="rounded-lg bg-white p-4 shadow-sm ring-1 ring-black/5"
              >
                <div className="flex items-baseline gap-3">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                      dj.relevanceScore >= 8
                        ? "bg-green-100 text-green-700"
                        : "bg-indigo-100 text-indigo-700"
                    }`}
                  >
                    {dj.relevanceScore}/10
                  </span>
                  <span className="font-semibold text-gray-900">{dj.job.title}</span>
                  <span className="ml-auto text-xs text-gray-400 whitespace-nowrap">
                    found {formatFound(dj.job.firstSeenAt)}
                  </span>
                </div>
                <p className="mt-1 text-sm text-gray-500">
                  {dj.job.company.name}
                  {dj.job.location ? ` · ${dj.job.location}` : ""}
                </p>
                {dj.claudeNote && (
                  <p className="mt-1 text-sm text-gray-600 italic">{dj.claudeNote}</p>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
                  <a
                    href={dj.job.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-indigo-600 hover:underline"
                  >
                    View job →
                  </a>
                  <a
                    href={linkedInConnectionsUrl(dj.job.company.name)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-[#0a66c2] hover:underline"
                  >
                    LinkedIn connections →
                  </a>
                  <div className="ml-auto">
                    <RatingButtons digestId={digest.id} jobId={dj.job.id} initialRating={dj.rating} initialRatingNote={dj.ratingNote} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {unqualified.length > 0 && (
        <details className="rounded-lg bg-white shadow-sm ring-1 ring-black/5">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-gray-600 hover:bg-gray-50">
            Below threshold — not emailed ({unqualified.length} jobs, score &lt; {MIN_RELEVANCE_SCORE})
          </summary>
          <div className="divide-y divide-gray-100">
            {unqualified.map((dj) => (
              <div key={dj.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 text-sm">
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-500">
                  {dj.relevanceScore}/10
                </span>
                <span className="text-gray-700">{dj.job.title}</span>
                <span className="text-gray-400">· {dj.job.company.name}</span>
                <span className="text-xs text-gray-300">{formatFound(dj.job.firstSeenAt)}</span>
                <div className="ml-auto flex items-center gap-3">
                  <a
                    href={dj.job.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-indigo-500 hover:underline"
                  >
                    View →
                  </a>
                  <a
                    href={linkedInConnectionsUrl(dj.job.company.name)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-[#0a66c2] hover:underline"
                  >
                    LinkedIn →
                  </a>
                  <RatingButtons digestId={digest.id} jobId={dj.job.id} initialRating={dj.rating} initialRatingNote={dj.ratingNote} />
                </div>
              </div>
            ))}
          </div>
        </details>
      )}
      {(() => {
        const noListings = companyStats.filter((cs) => cs.scraped === 0);
        if (noListings.length === 0) return null;
        const shown = noListings.slice(0, 2).map((cs) => cs.companyName).join(", ");
        const extra = noListings.length > 2 ? ` and ${noListings.length - 2} more` : "";
        return (
          <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            We weren&apos;t able to retrieve listings from <strong>{shown}{extra}</strong> this run.{" "}
            <Link href="/companies" className="font-medium underline underline-offset-2">
              Check your companies list
            </Link>{" "}
            to verify the URL or view those boards directly.
          </div>
        );
      })()}
    </div>
  );
}
