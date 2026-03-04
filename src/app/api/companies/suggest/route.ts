import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateCompanySuggestions } from "@/lib/pipeline/generateCompanySuggestions";

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;

  // Enforce eligibility gate: allow if (a) never generated, (b) 7+ days since last, or (c) new companies added since last
  const prefs = await prisma.preferences.findUnique({
    where: { userId },
    select: { suggestionsLastGeneratedAt: true },
  });

  const lastGenerated = prefs?.suggestionsLastGeneratedAt ?? null;
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const cooldownPassed = !lastGenerated || lastGenerated < sevenDaysAgo;

  if (!cooldownPassed) {
    const newCompanyCount = await prisma.company.count({
      where: { userId, createdAt: { gt: lastGenerated! } },
    });
    if (newCompanyCount === 0) {
      const nextEligibleAt = new Date(lastGenerated!.getTime() + 7 * 24 * 60 * 60 * 1000);
      return NextResponse.json(
        {
          error: "No new companies added since your last suggestions. Add a company or come back on " +
            nextEligibleAt.toLocaleDateString("en-US", { month: "short", day: "numeric" }) + ".",
          nextEligibleAt: nextEligibleAt.toISOString(),
        },
        { status: 429 }
      );
    }
  }

  try {
    const suggestions = await generateCompanySuggestions(userId);
    return NextResponse.json({ suggestions });
  } catch (err) {
    console.error("[suggest] Error generating suggestions:", err);
    return NextResponse.json({ error: "Failed to generate suggestions" }, { status: 500 });
  }
}
