import { prisma } from "@/lib/prisma";
import Anthropic from "@anthropic-ai/sdk";

export async function generateInsights(userId: string): Promise<string> {
  const client = new Anthropic();
  const ratedJobs = await prisma.digestJob.findMany({
    where: { rating: { not: null }, digest: { userId } },
    include: { job: { include: { company: true } } },
    orderBy: { id: "desc" },
    take: 200,
  });

  if (ratedJobs.length === 0) {
    throw new Error("No rated jobs yet.");
  }

  const lines = ratedJobs.map((dj) => {
    let line = `[${dj.rating?.toUpperCase()}] ${dj.job.title} @ ${dj.job.company.name}${dj.job.location ? ` (${dj.job.location})` : ""}`;
    if (dj.claudeNote) line += ` — AI note: "${dj.claudeNote}"`;
    if (dj.ratingNote) line += ` — User note: "${dj.ratingNote}"`;
    line += ` (AI score: ${dj.relevanceScore}/10)`;
    return line;
  });

  const userMessage = `The following are job listings that the candidate has rated:\n\n${lines.join("\n")}\n\nAnalyze these ratings and write a concise set of learned insights (3–6 bullet points) that describe what this candidate actually responds well to and what they dislike. Pay special attention to "User note:" entries — these are the candidate's own explanations for their ratings and carry the most signal (e.g. if they rated a role poor and noted "50% travel requirement", that is a concrete disqualifier to capture). Focus on concrete, actionable patterns — role types, seniority signals, company types, specific dealbreakers, or anything that clearly distinguishes great from poor ratings. These insights will be injected directly into a job-scoring prompt to improve future recommendations.`;

  const response = await client.messages.create({
    model: "claude-haiku-4-5-20251001",
    max_tokens: 512,
    temperature: 0,
    system:
      "You are analyzing a candidate's job rating history to extract learned preferences. Write bullet points only — no intro, no conclusion. Be specific and concrete. Start each bullet with '•'.",
    messages: [{ role: "user", content: userMessage }],
  });

  const insights =
    response.content[0].type === "text" ? response.content[0].text.trim() : "";

  const now = new Date();
  await prisma.preferences.upsert({
    where: { userId },
    update: { learnedInsights: insights, insightsRefreshedAt: now },
    create: {
      userId,
      targetRoles: "[]",
      keywords: "[]",
      seniorityLevels: "[]",
      targetLocations: "[]",
      excludedCategories: "[]",
      learnedInsights: insights,
      insightsRefreshedAt: now,
    },
  });

  return insights;
}
