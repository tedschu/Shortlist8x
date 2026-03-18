import Anthropic from "@anthropic-ai/sdk";
import { prisma } from "@/lib/prisma";

const PROFILE_MODEL = "claude-sonnet-4-6";

const SYSTEM_PROMPT = `You are writing a candidate profile that will be used by an AI job-matching engine to score job postings. This profile must be accurate and honest — it is read by an AI, not the candidate, so clarity and precision matter more than flattery.

Write the profile in third person ("The candidate...") in 350–450 words. Cover these four sections:

**Background** — What the candidate has done professionally and academically. Summarize their most relevant experience, roles held, and skills built. Be specific about seniority and years of experience.

**Career direction** — Where they are headed based on their stated preferences. What type of role, function, and environment are they targeting? If they are making a career pivot, describe the bridge they are building.

**Credibility assessment** — For each type of role they are targeting, give an honest assessment of how credible an applicant they are. This is the most important section for scoring accuracy. Be explicit:
- If the candidate has little or no professional experience in a field, state that they are not credible for mid-level, senior, or staff roles in that field — regardless of adjacent skills.
- If they are targeting roles at a level their background supports, say so clearly.
- Flag any meaningful gaps between their stated direction and their actual background.

**Preferences and dealbreakers** — Location preferences, seniority target, salary expectations, job categories to avoid, and any strong signals from past job ratings if available. These should be stated as concrete filters (e.g. "Prefers remote or NYC-based roles", "Should not receive senior/staff/principal titles in software engineering").`;

export async function generateCandidateProfile(userId: string): Promise<string> {
  const client = new Anthropic();

  const [resumes, rawPrefs] = await Promise.all([
    prisma.resume.findMany({
      where: { userId },
      select: { name: true, extractedText: true },
    }),
    prisma.preferences.findUnique({ where: { userId } }),
  ]);

  const parts: string[] = [];

  if (resumes.length > 0) {
    parts.push("## Resume(s)");
    for (const r of resumes) {
      parts.push(`[${r.name}]\n${r.extractedText.slice(0, 6000)}`);
    }
  }

  if (rawPrefs) {
    const targetRoles: string[] = JSON.parse(rawPrefs.targetRoles);
    const keywords: string[] = JSON.parse(rawPrefs.keywords);
    const seniorityLevels: string[] = JSON.parse(rawPrefs.seniorityLevels);
    const targetLocations: string[] = JSON.parse(rawPrefs.targetLocations);
    const excludedCategories: string[] = JSON.parse(rawPrefs.excludedCategories);

    const prefLines: string[] = ["## Stated Preferences"];
    if (targetRoles.length > 0) prefLines.push(`Target roles: ${targetRoles.join(", ")}`);
    if (seniorityLevels.length > 0) prefLines.push(`Seniority: ${seniorityLevels.join(", ")}`);
    if (targetLocations.length > 0) prefLines.push(`Locations: ${targetLocations.join(", ")}`);
    if (keywords.length > 0) prefLines.push(`Keywords: ${keywords.join(", ")}`);
    if (excludedCategories.length > 0) prefLines.push(`Exclude categories: ${excludedCategories.join(", ")}`);
    if (rawPrefs.salaryMin != null || rawPrefs.salaryMax != null) {
      const fmt = (n: number) => `$${(n / 1000).toFixed(0)}k`;
      if (rawPrefs.salaryMin != null && rawPrefs.salaryMax != null)
        prefLines.push(`Salary target: ${fmt(rawPrefs.salaryMin)}–${fmt(rawPrefs.salaryMax)}`);
      else if (rawPrefs.salaryMin != null)
        prefLines.push(`Salary target: ${fmt(rawPrefs.salaryMin)}+`);
      else if (rawPrefs.salaryMax != null)
        prefLines.push(`Salary target: up to ${fmt(rawPrefs.salaryMax)}`);
    }
    if (prefLines.length > 1) parts.push(prefLines.join("\n"));

    if (rawPrefs.learnedInsights) {
      parts.push(`## Learned insights from past job ratings\n${rawPrefs.learnedInsights}`);
    }
  }

  if (parts.length === 0) {
    throw new Error("No resume or preferences found — cannot generate profile.");
  }

  const response = await client.messages.create({
    model: PROFILE_MODEL,
    max_tokens: 1024,
    temperature: 0,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: parts.join("\n\n") }],
  });

  const profile =
    response.content[0].type === "text" ? response.content[0].text.trim() : "";

  const now = new Date();
  await prisma.preferences.upsert({
    where: { userId },
    update: { candidateProfile: profile, candidateProfileUpdatedAt: now },
    create: {
      userId,
      targetRoles: "[]",
      keywords: "[]",
      seniorityLevels: "[]",
      targetLocations: "[]",
      excludedCategories: "[]",
      candidateProfile: profile,
      candidateProfileUpdatedAt: now,
    },
  });

  return profile;
}
