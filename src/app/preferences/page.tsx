import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import PreferencesForm from "@/components/preferences/PreferencesForm";
import CandidateProfilePanel from "@/components/preferences/CandidateProfilePanel";
import type { ParsedPreferences } from "@/types";
import SetupPageBadge from "@/components/setup/SetupPageBadge";
import { computeSetupScore } from "@/lib/setupScore";

export default async function PreferencesPage() {
  const session = await getServerSession(authOptions);
  const userId = session!.user!.id;

  const [raw, companyCount, resumeCount, ratedJobCount, digestCount] = await Promise.all([
    prisma.preferences.findUnique({ where: { userId } }),
    prisma.company.count({ where: { isActive: true, userId } }),
    prisma.resume.count({ where: { userId } }),
    prisma.digestJob.count({ where: { digest: { userId }, rating: { not: null } } }),
    prisma.digest.count({ where: { userId } }),
  ]);

  const prefs: ParsedPreferences = raw
    ? {
        id: raw.id,
        targetRoles: JSON.parse(raw.targetRoles),
        keywords: JSON.parse(raw.keywords),
        seniorityLevels: JSON.parse(raw.seniorityLevels),
        targetLocations: JSON.parse(raw.targetLocations),
        excludedCategories: JSON.parse(raw.excludedCategories),
        learnedInsights: raw.learnedInsights,
        candidateProfile: raw.candidateProfile,
        candidateProfileUpdatedAt: raw.candidateProfileUpdatedAt,
        salaryMin: raw.salaryMin,
        salaryMax: raw.salaryMax,
      }
    : {
        id: 0,
        targetRoles: [],
        keywords: [],
        seniorityLevels: [],
        targetLocations: [],
        excludedCategories: [],
        learnedInsights: null,
        salaryMin: null,
        salaryMax: null,
      };

  const score = computeSetupScore({
    resumeCount,
    companyCount,
    targetRoles: prefs.targetRoles,
    seniorityLevels: prefs.seniorityLevels,
    keywords: prefs.keywords,
    scheduleEnabled: raw?.scheduleEnabled ?? false,
    ratedJobCount,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Preferences</h1>
          <p className="mt-1 text-sm text-gray-600">
            The more specific you are here, the better your daily digest will be. The AI uses your target roles, seniority, keywords, and location to rank every posting — thoughtful inputs lead to noticeably sharper results.
          </p>
        </div>
        <SetupPageBadge
          score={score}
          earned={score.preferences >= 30}
          hint="Set target roles, seniority levels, and keywords"
          doneText="All preference fields set ✓"
          congratsText="Preferences set! Head to the dashboard to run your first digest."
          nextHref="/"
          nextLabel="Go to dashboard →"
        />
      </div>
      <PreferencesForm initial={prefs} hasRunDigest={digestCount > 0} scheduleEnabled={raw?.scheduleEnabled ?? false} resumeCount={resumeCount} />
      <CandidateProfilePanel
        initialProfile={prefs.candidateProfile}
        initialUpdatedAt={raw?.candidateProfileUpdatedAt?.toISOString() ?? null}
      />
    </div>
  );
}
