import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import PreferencesForm from "@/components/preferences/PreferencesForm";
import LearnedInsightsPanel from "@/components/preferences/LearnedInsightsPanel";
import type { ParsedPreferences } from "@/types";

export default async function PreferencesPage() {
  const session = await getServerSession(authOptions);
  const userId = session!.user!.id;
  const raw = await prisma.preferences.findUnique({ where: { userId } });

  const prefs: ParsedPreferences = raw
    ? {
        id: raw.id,
        targetRoles: JSON.parse(raw.targetRoles),
        keywords: JSON.parse(raw.keywords),
        seniorityLevels: JSON.parse(raw.seniorityLevels),
        targetLocations: JSON.parse(raw.targetLocations),
        excludedCategories: JSON.parse(raw.excludedCategories),
        learnedInsights: raw.learnedInsights,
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Preferences</h1>
        <p className="mt-1 text-sm text-gray-500">
          Define what you are looking for. The AI uses these alongside your resumes to rank job postings.
        </p>
      </div>
      <PreferencesForm initial={prefs} />
      <LearnedInsightsPanel
        initialInsights={prefs.learnedInsights}
        initialInsightsRefreshedAt={raw?.insightsRefreshedAt?.toISOString() ?? null}
      />
    </div>
  );
}
