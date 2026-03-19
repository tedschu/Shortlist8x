import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import CompanyList from "@/components/companies/CompanyList";
import SetupPageBadge from "@/components/setup/SetupPageBadge";
import { computeSetupScore } from "@/lib/setupScore";

export default async function CompaniesPage({
  searchParams,
}: {
  searchParams: Promise<{ onboarded?: string }>;
}) {
  const { onboarded } = await searchParams;
  const session = await getServerSession(authOptions);
  const userId = session!.user!.id;

  const [companies, prefs, resumeCount, ratedJobCount, savedSuggestions] = await Promise.all([
    prisma.company.findMany({ where: { userId }, orderBy: { name: "asc" } }),
    prisma.preferences.findUnique({ where: { userId } }),
    prisma.resume.count({ where: { userId } }),
    prisma.digestJob.count({ where: { digest: { userId }, rating: { not: null } } }),
    prisma.suggestedCompany.findMany({ where: { userId }, orderBy: { id: "asc" } }),
  ]);

  const score = computeSetupScore({
    resumeCount,
    companyCount: companies.filter((c) => c.isActive).length,
    targetRoles: prefs ? JSON.parse(prefs.targetRoles) : [],
    seniorityLevels: prefs ? JSON.parse(prefs.seniorityLevels) : [],
    keywords: prefs ? JSON.parse(prefs.keywords) : [],
    scheduleEnabled: prefs?.scheduleEnabled ?? false,
    ratedJobCount,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Companies</h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage the companies whose job boards are tracked daily.
          </p>
        </div>
        <SetupPageBadge
          score={score}
          earned={companies.some((c) => c.isActive && c.urlVerified)}
          initialCelebrating={onboarded === "true" && companies.some((c) => c.isActive && c.urlVerified)}
          hint="Add at least 1 company (5+ recommended)"
          doneText="Companies added ✓"
          congratsText="Well done — companies added! Keep adding for full score, or go to the next step."
          nextHref="/resumes"
          nextLabel="Upload your resume →"
        />
      </div>
      <CompanyList
        initialCompanies={companies}
        resumeCount={resumeCount}
        suggestionsLastGeneratedAt={prefs?.suggestionsLastGeneratedAt?.toISOString() ?? null}
        initialSuggestions={savedSuggestions.map((s) => ({
          id: s.id,
          name: s.name,
          reason: s.reason,
          careersUrl: s.careersUrl ?? undefined,
        }))}
        hasPreferences={!!(
          (prefs ? JSON.parse(prefs.targetRoles) : []).length > 0 ||
          (prefs ? JSON.parse(prefs.keywords) : []).length > 0 ||
          (prefs ? JSON.parse(prefs.seniorityLevels) : []).length > 0
        )}
      />
    </div>
  );
}
