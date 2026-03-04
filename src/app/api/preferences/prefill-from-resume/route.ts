import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import Anthropic from "@anthropic-ai/sdk";

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;

  // Get most recent resume
  const resume = await prisma.resume.findFirst({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: { extractedText: true, name: true },
  });

  if (!resume) {
    return NextResponse.json({ error: "No resume found. Upload a resume first." }, { status: 404 });
  }

  const client = new Anthropic();

  const prompt = `Extract the following from this resume and return ONLY valid JSON (no markdown, no explanation):

1. targetRoles: Array of 1-5 job titles the candidate has held or is clearly targeting. Use clean title names (e.g. "Software Engineer", "Product Manager", "Data Scientist").
2. seniorityLevels: Array of seniority levels that apply, choosing ONLY from this exact list: ["Intern", "Junior", "Mid-level", "Senior", "Staff", "Principal", "Lead", "Manager", "Director", "VP", "C-level"]. Infer from the most recent role title and years of experience.
3. keywords: Array of 5-15 specific skills, technologies, tools, or frameworks found in the skills or experience sections. Use exact names (e.g. "TypeScript", "React", "PostgreSQL").
4. targetLocations: Array of 0-3 city or region names inferred from the locations of recent positions (e.g. ["San Francisco", "New York"]). Include "Remote" only if the resume explicitly mentions remote work. If locations are unclear, return [].

Return exactly this shape:
{"targetRoles":[],"seniorityLevels":[],"keywords":[],"targetLocations":[]}

Resume text:
${resume.extractedText.slice(0, 6000)}`;

  try {
    const response = await client.messages.create({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 512,
      temperature: 0,
      system:
        "You are a structured data extractor. Return ONLY valid JSON — no markdown fences, no prose before or after.",
      messages: [{ role: "user", content: prompt }],
    });

    const raw = response.content[0].type === "text" ? response.content[0].text.trim() : "";

    // Strip markdown fences if model added them anyway
    const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    const parsed = JSON.parse(cleaned);

    const targetRoles = Array.isArray(parsed.targetRoles)
      ? parsed.targetRoles.filter((s: unknown) => typeof s === "string").slice(0, 10)
      : [];
    const seniorityLevels = Array.isArray(parsed.seniorityLevels)
      ? parsed.seniorityLevels.filter((s: unknown) => typeof s === "string")
      : [];
    const keywords = Array.isArray(parsed.keywords)
      ? parsed.keywords.filter((s: unknown) => typeof s === "string").slice(0, 20)
      : [];
    const targetLocations = Array.isArray(parsed.targetLocations)
      ? parsed.targetLocations.filter((s: unknown) => typeof s === "string").slice(0, 5)
      : [];

    return NextResponse.json({ targetRoles, seniorityLevels, keywords, targetLocations, resumeName: resume.name });
  } catch (err) {
    console.error("[prefill-from-resume] Error:", err);
    return NextResponse.json({ error: "Failed to parse resume. Try again." }, { status: 500 });
  }
}
