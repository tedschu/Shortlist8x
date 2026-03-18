import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateCandidateProfile } from "@/lib/pipeline/generateCandidateProfile";

// POST — regenerate profile via AI
export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = session.user.id;

  try {
    const profile = await generateCandidateProfile(userId);
    const prefs = await prisma.preferences.findUnique({
      where: { userId },
      select: { candidateProfileUpdatedAt: true },
    });
    return NextResponse.json({
      candidateProfile: profile,
      candidateProfileUpdatedAt: prefs?.candidateProfileUpdatedAt ?? null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes("No resume or preferences")) {
      return NextResponse.json({ error: "Add a resume or preferences first." }, { status: 400 });
    }
    console.error("[profile] AI error:", err);
    return NextResponse.json({ error: "Failed to generate profile." }, { status: 500 });
  }
}

// PUT — save user-edited profile text
export async function PUT(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = session.user.id;

  const { candidateProfile } = await request.json();
  if (typeof candidateProfile !== "string") {
    return NextResponse.json({ error: "candidateProfile must be a string" }, { status: 400 });
  }

  const now = new Date();
  await prisma.preferences.upsert({
    where: { userId },
    update: { candidateProfile, candidateProfileUpdatedAt: now },
    create: {
      userId,
      targetRoles: "[]",
      keywords: "[]",
      seniorityLevels: "[]",
      targetLocations: "[]",
      excludedCategories: "[]",
      candidateProfile,
      candidateProfileUpdatedAt: now,
    },
  });

  return NextResponse.json({ candidateProfile, candidateProfileUpdatedAt: now });
}
