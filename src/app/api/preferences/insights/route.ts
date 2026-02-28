import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateInsights } from "@/lib/pipeline/generateInsights";

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = session.user.id;

  try {
    const insights = await generateInsights(userId);
    const prefs = await prisma.preferences.findUnique({
      where: { userId },
      select: { insightsRefreshedAt: true },
    });
    return NextResponse.json({
      insights,
      insightsRefreshedAt: prefs?.insightsRefreshedAt ?? null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message === "No rated jobs yet.") {
      return NextResponse.json(
        { error: "No rated jobs yet. Rate some listings first." },
        { status: 400 }
      );
    }
    console.error("[insights] AI error:", err);
    return NextResponse.json({ error: "Failed to generate insights" }, { status: 500 });
  }
}
