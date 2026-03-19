import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import ResumeList from "@/components/resumes/ResumeList";
import SetupPageBadge from "@/components/setup/SetupPageBadge";
import { computeSetupScore } from "@/lib/setupScore";

export default async function ResumesPage() {
  const session = await getServerSession(authOptions);
  const userId = session!.user!.id;

  const [resumes, prefs, companyCount, ratedJobCount] = await Promise.all([
    prisma.resume.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, fileName: true, createdAt: true },
    }),
    prisma.preferences.findUnique({ where: { userId } }),
    prisma.company.count({ where: { isActive: true, userId } }),
    prisma.digestJob.count({ where: { digest: { userId }, rating: { not: null } } }),
  ]);

  const hasPreferences = !!(
    (prefs ? JSON.parse(prefs.targetRoles) : []).length > 0 ||
    (prefs ? JSON.parse(prefs.keywords) : []).length > 0 ||
    (prefs ? JSON.parse(prefs.seniorityLevels) : []).length > 0
  );

  const score = computeSetupScore({
    resumeCount: resumes.length,
    companyCount,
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
          <h1 className="text-2xl font-bold text-gray-900">Resumes</h1>
          <p className="mt-1 text-sm text-gray-500">
            Upload PDF resumes to give the AI context about your background. Upload multiple resumes to signal interest in multiple role types.
          </p>
        </div>
        <SetupPageBadge
          score={score}
          earned={score.resume >= 20}
          hint="Upload at least one resume"
          doneText="Resume uploaded ✓"
          congratsText="Resume uploaded! Now set your preferences."
          nextHref="/preferences"
          nextLabel="Set preferences →"
        />
      </div>
      <ResumeList
        initialResumes={resumes.map((r) => ({
          ...r,
          createdAt: r.createdAt.toISOString(),
        }))}
        hasPreferences={hasPreferences}
      />
    </div>
  );
}
