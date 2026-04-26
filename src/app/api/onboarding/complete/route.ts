import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import Anthropic from "@anthropic-ai/sdk";
import { detectAtsFromUrl } from "@/lib/detectAts";
import { findJobBoardUrl } from "@/lib/findJobBoardUrl";

const anthropic = new Anthropic();

interface CreatedCompany {
  id: number;
  name: string;
  atsType: string;
  slug: string;
}

interface FailedCompany {
  name: string;
}

interface Suggestion {
  id: number;
  name: string;
  reason: string;
  careersUrl?: string;
}


/** Generate 4-5 company suggestions based on entered company names + optional location. */
async function generateOnboardingSuggestions(
  companyNames: string[],
  locationHint?: string
): Promise<Array<{ name: string; reason: string; careersUrl?: string }>> {
  const locationContext = locationHint
    ? `The user is located in ${locationHint} (treat this as their exact location — do not reinterpret it). Prefer companies with offices there or that are remote-friendly.`
    : "No location preference — suggest companies regardless of location.";

  const prompt = `You are helping a new job seeker set up their job search.

They are tracking these companies:
${companyNames.join(", ")}

${locationContext}

Suggest exactly 5 companies they are NOT already tracking that are similar in industry, stage, or culture to the companies listed above. For each, write one concise sentence explaining why it's a good match. Also include the direct URL to that company's careers/jobs page (not the homepage).

Do not suggest any of: ${companyNames.join(", ")}

Return JSON only — no prose, no markdown:
[{"name": "Company Name", "reason": "One sentence why.", "careersUrl": "https://company.com/jobs"}]`;

  try {
    const response = await anthropic.messages.create({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 512,
      temperature: 0.3,
      system: "You are a career advisor. Return only valid JSON arrays.",
      messages: [{ role: "user", content: prompt }],
    });

    const text =
      response.content[0].type === "text" ? response.content[0].text.trim() : "";
    const jsonStart = text.search(/\[/);
    const jsonEnd = text.lastIndexOf("]");
    if (jsonStart === -1 || jsonEnd <= jsonStart) return [];

    const parsed = JSON.parse(text.slice(jsonStart, jsonEnd + 1));
    if (!Array.isArray(parsed)) return [];

    const excluded = new Set(companyNames.map((n) => n.toLowerCase()));
    return parsed
      .filter((s) => typeof s.name === "string" && typeof s.reason === "string")
      .filter((s) => !excluded.has(s.name.toLowerCase()))
      .map((s) => ({
        name: s.name,
        reason: s.reason,
        careersUrl:
          typeof s.careersUrl === "string" && s.careersUrl.startsWith("http")
            ? s.careersUrl
            : undefined,
      }))
      .slice(0, 5);
  } catch (err) {
    console.error("[onboarding] Error generating suggestions:", err);
    return [];
  }
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const userId = session.user.id;
  const body = await request.json();
  const { roles, companies, locationHint } = body as {
    roles: string[];
    companies: string[];
    locationHint?: string;
  };

  if (!Array.isArray(roles) || roles.length === 0) {
    return NextResponse.json({ error: "At least one role is required" }, { status: 400 });
  }
  if (!Array.isArray(companies) || companies.length === 0) {
    return NextResponse.json({ error: "At least one company is required" }, { status: 400 });
  }

  // 1. Save target roles + seed targetLocations from geolocation hint
  const existingPrefs = await prisma.preferences.findUnique({
    where: { userId },
    select: { targetLocations: true },
  });
  const existingLocations: string[] = existingPrefs
    ? JSON.parse(existingPrefs.targetLocations)
    : [];
  const newLocations =
    locationHint && !existingLocations.includes(locationHint)
      ? [...existingLocations, locationHint]
      : existingLocations;

  await prisma.preferences.upsert({
    where: { userId },
    update: {
      targetRoles: JSON.stringify(roles),
      ...(locationHint && { targetLocations: JSON.stringify(newLocations) }),
    },
    create: {
      userId,
      targetRoles: JSON.stringify(roles),
      targetLocations: JSON.stringify(locationHint ? [locationHint] : []),
    },
  });

  // 2. Look up job board URLs and create company records
  const created: CreatedCompany[] = [];
  const failed: FailedCompany[] = [];

  for (const companyName of companies) {
    const trimmed = companyName.trim();
    if (!trimmed) continue;

    let atsType = "manual";
    let slug = trimmed.toLowerCase().replace(/[^a-z0-9-]/g, "-");

    const url = await findJobBoardUrl(trimmed);
    if (url) {
      const detected = await detectAtsFromUrl(url);
      if ("atsType" in detected) {
        atsType = detected.atsType;
        slug = detected.slug;
      }
    }

    try {
      const company = await prisma.company.create({
        data: {
          name: trimmed,
          atsType,
          slug,
          sourceUrl: url ?? null,
          urlVerified: false,
          userId,
        },
      });
      created.push({ id: company.id, name: company.name, atsType, slug });
    } catch (err: unknown) {
      if (err instanceof Error && err.message.includes("Unique constraint")) {
        // Company already exists — treat as created (skip silently)
        const existing = await prisma.company.findFirst({
          where: { userId, slug },
        });
        if (existing) {
          created.push({ id: existing.id, name: existing.name, atsType: existing.atsType, slug: existing.slug });
        } else {
          failed.push({ name: trimmed });
        }
      } else {
        console.error(`[onboarding] Failed to create ${trimmed}:`, err);
        failed.push({ name: trimmed });
      }
    }

    // Brief delay between companies to stay within rate limits
    await new Promise((r) => setTimeout(r, 2000));
  }

  // 3. Generate suggestions
  let suggestions: Suggestion[] = [];
  if (created.length > 0) {
    const rawSuggestions = await generateOnboardingSuggestions(
      created.map((c) => c.name),
      locationHint
    );

    if (rawSuggestions.length > 0) {
      // Clear existing and save new suggestions
      await prisma.suggestedCompany.deleteMany({ where: { userId } });
      await prisma.suggestedCompany.createMany({
        data: rawSuggestions.map((s) => ({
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
      suggestions = saved.map((s) => ({
        id: s.id,
        name: s.name,
        reason: s.reason,
        careersUrl: s.careersUrl ?? undefined,
      }));

      // Update suggestionsLastGeneratedAt
      await prisma.preferences.update({
        where: { userId },
        data: {
          suggestionsLastGeneratedAt: new Date(),
          suggestedCompanyNames: JSON.stringify(rawSuggestions.map((s) => s.name)),
        },
      });
    }
  }

  return NextResponse.json({ created, failed, suggestions });
}
