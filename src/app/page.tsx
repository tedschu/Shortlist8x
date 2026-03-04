import Link from "next/link";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import PipelinePanel from "@/components/dashboard/PipelinePanel";
import ResendVerificationButton from "@/components/dashboard/ResendVerificationButton";
import QuickStartPanel from "@/components/dashboard/QuickStartPanel";
import { computeSetupScore } from "@/lib/setupScore";

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);
  const userId = session!.user!.id;

  const [companyCount, jobCount, digestCount, lastDigest, prefs, userRecord, resumeCount, ratedJobCount] = await Promise.all([
    prisma.company.count({ where: { isActive: true, userId } }),
    prisma.job.count({ where: { company: { userId } } }),
    prisma.digest.count({ where: { emailSentAt: { not: null }, userId } }),
    prisma.digest.findFirst({
      where: { userId },
      orderBy: { ranAt: "desc" },
      include: {
        _count: { select: { digestJobs: { where: { relevanceScore: { gte: 7 } } } } },
      },
    }),
    prisma.preferences.findUnique({ where: { userId } }),
    prisma.user.findUnique({ where: { id: userId }, select: { emailVerified: true, isAdmin: true } }),
    prisma.resume.count({ where: { userId } }),
    prisma.digestJob.count({ where: { digest: { userId }, rating: { not: null } } }),
  ]);

  const targetRoles = prefs ? JSON.parse(prefs.targetRoles) : [];
  const keywords = prefs ? JSON.parse(prefs.keywords) : [];
  const seniorityLevels = prefs ? JSON.parse(prefs.seniorityLevels) : [];

  const hasPreferences = !!(targetRoles.length > 0 || keywords.length > 0 || seniorityLevels.length > 0);

  const setupScore = computeSetupScore({
    resumeCount,
    companyCount,
    targetRoles,
    seniorityLevels,
    keywords,
    scheduleEnabled: prefs?.scheduleEnabled ?? false,
    ratedJobCount,
  });

  const scheduleConfig = {
    enabled: prefs?.scheduleEnabled ?? false,
    cadence: (prefs?.scheduleCadence ?? "daily_weekdays") as "daily" | "daily_weekdays" | "weekly",
    hour: prefs?.scheduleHour ?? 9,
  };

  const lastRunLabel = lastDigest
    ? new Date(lastDigest.ranAt).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "Never";

  const showVerificationBanner = !userRecord?.emailVerified && !userRecord?.isAdmin;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="mt-1 text-sm text-gray-500">
          Monitor job postings across your target companies
        </p>
      </div>

      {showVerificationBanner && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-800">
          <strong>Verify your email to use the pipeline.</strong>{" "}
          Check your inbox for a verification link, or{" "}
          <ResendVerificationButton />
        </div>
      )}

      {companyCount === 0 && (
        <div className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-black/5">
          <h2 className="text-base font-semibold text-gray-900">Welcome to Shortlist8x</h2>
          <p className="mt-2 text-sm text-gray-600">
            Shortlist8x monitors job boards at companies you choose, AI-ranks new postings against your resume and preferences each day, and emails you a curated digest. The goal: spend less time searching and more time applying where it actually matters.
          </p>
          <p className="mt-3 text-sm">
            <Link href="/about" className="text-indigo-600 hover:underline">
              Learn more about the strategy →
            </Link>
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Active companies", href: "/companies", value: companyCount },
          { label: "Jobs scraped", href: "/jobs", value: jobCount },
          { label: "Digests sent", href: "/digests", value: digestCount },
          { label: "Last run", href: "/digests", value: lastRunLabel },
        ].map(({ label, href, value }) => (
          <Link
            key={label}
            href={href}
            className="rounded-lg bg-white p-5 shadow-sm ring-1 ring-black/5 transition-shadow hover:shadow-md"
          >
            <p className="text-sm text-gray-500">{label}</p>
            <p className="mt-1 text-2xl font-semibold text-gray-900">{value}</p>
          </Link>
        ))}
      </div>

      <PipelinePanel initialSchedule={scheduleConfig} companyCount={companyCount} hasPreferences={hasPreferences} />

      {lastDigest && (
        <div className="rounded-lg bg-white p-5 shadow-sm ring-1 ring-black/5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Most recent digest</p>
              <p className="mt-1 text-sm text-gray-700">
                {lastDigest._count.digestJobs === 0
                  ? "No highly relevant jobs found"
                  : lastDigest._count.digestJobs === 1
                  ? "1 relevant job found"
                  : `${lastDigest._count.digestJobs} relevant jobs found`}
                {" "}
                <span className="text-gray-400">· {lastDigest.totalScored} scored total</span>
              </p>
              <p className="mt-0.5 text-xs text-gray-400">
                {new Date(lastDigest.ranAt).toLocaleDateString("en-US", {
                  month: "short", day: "numeric", year: "numeric",
                  hour: "numeric", minute: "2-digit",
                })}
              </p>
            </div>
            <Link
              href={`/digests/${lastDigest.id}`}
              className="shrink-0 rounded-md border border-gray-200 px-3 py-1.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50 transition-colors"
            >
              View digest →
            </Link>
          </div>
        </div>
      )}

      <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-6 shadow-sm">
        <h2 className="text-base font-semibold text-indigo-900">Your scoring improves over time</h2>
        <p className="mt-1 text-sm text-indigo-800">
          After each digest, visit the{" "}
          <Link href="/digests" className="font-medium underline underline-offset-2">
            digest detail page
          </Link>{" "}
          and rate each listing — <strong>Poor</strong>, <strong>OK</strong>, or <strong>Great</strong>. Once you&apos;ve rated a handful of jobs, go to{" "}
          <Link href="/preferences" className="font-medium underline underline-offset-2">
            Preferences
          </Link>{" "}
          and click <strong>Refresh insights</strong>. Shortlist8x will auto-refresh insights for active users every 7 days, or you can trigger it manually at any time from the{" "}
          <Link href="/preferences" className="font-medium underline underline-offset-2">
            Preferences
          </Link>{" "}
          page.
        </p>
      </div>

      <QuickStartPanel
        defaultOpen={!(companyCount > 0 && hasPreferences && resumeCount > 0)}
        companyCount={companyCount}
        hasPreferences={hasPreferences}
        resumeCount={resumeCount}
        score={setupScore}
      />
    </div>
  );
}
