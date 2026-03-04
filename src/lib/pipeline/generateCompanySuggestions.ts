import Anthropic from "@anthropic-ai/sdk";
import { prisma } from "@/lib/prisma";

export interface CompanySuggestion {
  id: number;
  name: string;
  reason: string;
  careersUrl?: string;
}

export async function generateCompanySuggestions(
  userId: string
): Promise<CompanySuggestion[]> {
  const client = new Anthropic();
  const [companies, prefs] = await Promise.all([
    prisma.company.findMany({
      where: { userId, isActive: true },
      select: { id: true, name: true },
    }),
    prisma.preferences.findUnique({
      where: { userId },
      select: { targetLocations: true, suggestedCompanyNames: true },
    }),
  ]);

  if (companies.length < 3) return [];

  // Pick up to 5 seed companies, preferring those with high-rated jobs
  const ratingScores = await prisma.digestJob.groupBy({
    by: ["jobId"],
    where: { digest: { userId }, rating: { not: null } },
    _avg: { relevanceScore: true },
  });

  // Map jobId → avg score, then join to company
  const jobCompanyMap = await prisma.job.findMany({
    where: { id: { in: ratingScores.map((r) => r.jobId) }, company: { userId } },
    select: { id: true, companyId: true },
  });

  const companyScoreMap = new Map<number, number>();
  for (const jcm of jobCompanyMap) {
    const rs = ratingScores.find((r) => r.jobId === jcm.id);
    if (rs?._avg.relevanceScore != null) {
      const existing = companyScoreMap.get(jcm.companyId) ?? 0;
      companyScoreMap.set(jcm.companyId, Math.max(existing, rs._avg.relevanceScore));
    }
  }

  const sorted = [...companies].sort((a, b) => {
    const sa = companyScoreMap.get(a.id) ?? 0;
    const sb = companyScoreMap.get(b.id) ?? 0;
    return sb - sa;
  });

  const seedCompanies = sorted.slice(0, 5).map((c) => c.name);
  const allCompanyNames = companies.map((c) => c.name);
  const alreadySuggested: string[] = JSON.parse(prefs?.suggestedCompanyNames ?? "[]");
  const excluded = new Set([...allCompanyNames.map((n) => n.toLowerCase()), ...alreadySuggested.map((n) => n.toLowerCase())]);

  const locations: string[] = JSON.parse(prefs?.targetLocations ?? "[]");
  const locationContext = locations.length > 0
    ? `The user prefers: ${locations.join(", ")}. Only suggest companies with significant office presence in those locations or that are well-known as remote-friendly.`
    : "The user has no location preference set — suggest companies regardless of location.";

  const prompt = `You are helping a job seeker discover new companies to target.

The user is currently tracking these companies:
${allCompanyNames.join(", ")}

Their highest-signal companies (most relevant based on job ratings) are:
${seedCompanies.join(", ")}

${locationContext}

Suggest exactly 5 companies the user is NOT already tracking that are similar in industry, stage, or culture to their seed companies. For each, write one concise sentence explaining why it's a good match for someone tracking the seed companies above. Also include the direct URL to that company's careers/jobs page (not the homepage).

Do not suggest any of these (already tracked or previously suggested):
${[...excluded].join(", ")}

Return JSON only — no prose, no markdown:
[{"name": "Company Name", "reason": "One sentence why.", "careersUrl": "https://company.com/jobs"}]`;

  let content: string;
  try {
    const response = await client.messages.create({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 512,
      temperature: 0.3,
      system: "You are a career advisor helping job seekers discover relevant companies. Return only valid JSON arrays.",
      messages: [{ role: "user", content: prompt }],
    });
    content = response.content[0].type === "text" ? response.content[0].text.trim() : "";
  } catch (err) {
    console.error("[suggestions] AI error:", err);
    return [];
  }

  type ParsedSuggestion = { name: string; reason: string; careersUrl?: string };
  let suggestions: ParsedSuggestion[];
  try {
    const jsonStart = content.search(/\[/);
    const jsonEnd = content.lastIndexOf("]");
    const clean = jsonStart !== -1 && jsonEnd > jsonStart ? content.slice(jsonStart, jsonEnd + 1) : content;
    const parsed = JSON.parse(clean);
    if (!Array.isArray(parsed)) return [];
    suggestions = parsed
      .filter((s) => typeof s.name === "string" && typeof s.reason === "string")
      .filter((s) => !excluded.has(s.name.toLowerCase()))
      .map((s) => ({
        name: s.name,
        reason: s.reason,
        careersUrl: typeof s.careersUrl === "string" && s.careersUrl.startsWith("http") ? s.careersUrl : undefined,
      }))
      .slice(0, 5);
  } catch {
    console.error("[suggestions] Failed to parse AI response:", content.slice(0, 300));
    return [];
  }

  if (suggestions.length === 0) return [];

  // Update exclusion list + timestamp; overwrite current DB suggestions with the new batch
  const newNames = [...alreadySuggested, ...suggestions.map((s) => s.name)];
  await Promise.all([
    prisma.preferences.upsert({
      where: { userId },
      update: {
        suggestionsLastGeneratedAt: new Date(),
        suggestedCompanyNames: JSON.stringify(newNames),
      },
      create: {
        userId,
        suggestionsLastGeneratedAt: new Date(),
        suggestedCompanyNames: JSON.stringify(newNames),
      },
    }),
    prisma.suggestedCompany.deleteMany({ where: { userId } }),
  ]);

  await prisma.suggestedCompany.createMany({
    data: suggestions.map((s) => ({
      userId,
      name: s.name,
      reason: s.reason,
      careersUrl: s.careersUrl ?? null,
    })),
  });

  const saved = await prisma.suggestedCompany.findMany({
    where: { userId },
    orderBy: { id: "asc" },
  });

  return saved.map((r) => ({
    id: r.id,
    name: r.name,
    reason: r.reason,
    careersUrl: r.careersUrl ?? undefined,
  }));
}
