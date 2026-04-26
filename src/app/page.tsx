import Link from "next/link";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import PipelinePanel from "@/components/dashboard/PipelinePanel";
import ResendVerificationButton from "@/components/dashboard/ResendVerificationButton";
import QuickStartPanel from "@/components/dashboard/QuickStartPanel";
import { computeSetupScore } from "@/lib/setupScore";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ digestActivated?: string }>;
}) {
  const { digestActivated } = await searchParams;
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
      {digestActivated === "true" && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-5 py-4 text-sm text-green-800">
          <strong>You&apos;re enrolled!</strong> Your first digest will arrive tomorrow morning. You can adjust the schedule anytime below.
        </div>
      )}
      <QuickStartPanel
        defaultOpen={companyCount > 0 && !(hasPreferences && resumeCount > 0)}
        firstName={session?.user?.name?.split(" ")[0]}
        companyCount={companyCount}
        hasPreferences={hasPreferences}
        resumeCount={resumeCount}
        score={setupScore}
        hasRunDigest={digestCount > 0}
      />


{showVerificationBanner && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-800">
          <strong>Verify your email to use the pipeline.</strong>{" "}
          Check your inbox for a verification link, or{" "}
          <ResendVerificationButton />
        </div>
      )}

      {digestCount > 0 && (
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
      )}

      <PipelinePanel
        initialSchedule={scheduleConfig}
        companyCount={companyCount}
        hasPreferences={hasPreferences}
        setupScore={setupScore}
        lastDigest={lastDigest ? {
          id: lastDigest.id,
          ranAt: lastDigest.ranAt.toISOString(),
          relevantJobs: lastDigest._count.digestJobs,
          totalScored: lastDigest.totalScored ?? 0,
        } : undefined}
      />

      <div className="relative !mt-14 rounded-lg border border-indigo-200 bg-indigo-50 p-6 shadow-sm">
        {/* AI tip icon */}
        <div className="absolute -top-3 -left-3 flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600 shadow-md ring-2 ring-white">
          <svg className="h-3.5 w-3.5 text-white" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
            <path d="M18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456z" />
          </svg>
        </div>
        <p className="text-xs font-semibold uppercase tracking-widest text-indigo-500">Shortlist tip</p>
        <h2 className="mt-1 text-base font-semibold text-indigo-800">Rate listings after each digest and watch your matches improve over time</h2>
        <p className="mt-1 text-sm text-indigo-700">
          After each digest, rate the matches — <strong>Poor</strong>, <strong>OK</strong>, or <strong>Great</strong>. Shortlist8x uses your feedback to refine how it scores future jobs, learning which roles and companies are actually a fit over time.
        </p>
        <p className="mt-3 text-xs text-indigo-500">
          Trigger a manual refresh anytime from{" "}
          <Link href="/preferences" className="font-medium underline underline-offset-2">
            Preferences → Refresh insights
          </Link>
          .
        </p>
      </div>

    </div>
  );
}
