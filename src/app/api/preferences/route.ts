import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { ParsedPreferences } from "@/types";
import { generateCandidateProfile } from "@/lib/pipeline/generateCandidateProfile";

function serialize(prefs: ParsedPreferences) {
  return {
    targetRoles: JSON.stringify(prefs.targetRoles),
    keywords: JSON.stringify(prefs.keywords),
    seniorityLevels: JSON.stringify(prefs.seniorityLevels),
    targetLocations: JSON.stringify(prefs.targetLocations),
    excludedCategories: JSON.stringify(prefs.excludedCategories),
    salaryMin: prefs.salaryMin ?? null,
    salaryMax: prefs.salaryMax ?? null,
  };
}

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const prefs = await prisma.preferences.findUnique({ where: { userId: session.user.id } });
  if (!prefs) {
    return NextResponse.json({
      id: null,
      targetRoles: [],
      keywords: [],
      seniorityLevels: [],
      targetLocations: [],
      excludedCategories: [],
      salaryMin: null,
      salaryMax: null,
    });
  }
  return NextResponse.json({
    id: prefs.id,
    targetRoles: JSON.parse(prefs.targetRoles),
    keywords: JSON.parse(prefs.keywords),
    seniorityLevels: JSON.parse(prefs.seniorityLevels),
    targetLocations: JSON.parse(prefs.targetLocations),
    excludedCategories: JSON.parse(prefs.excludedCategories),
    salaryMin: prefs.salaryMin,
    salaryMax: prefs.salaryMax,
  });
}

export async function PUT(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body: ParsedPreferences = await request.json();
  const data = serialize(body);
  const userId = session.user.id;

  const prefs = await prisma.preferences.upsert({
    where: { userId },
    update: data,
    create: { userId, ...data },
  });

  generateCandidateProfile(userId).catch((e) =>
    console.error("[profile] regen after preferences save failed:", e)
  );

  return NextResponse.json({
    id: prefs.id,
    targetRoles: JSON.parse(prefs.targetRoles),
    keywords: JSON.parse(prefs.keywords),
    seniorityLevels: JSON.parse(prefs.seniorityLevels),
    targetLocations: JSON.parse(prefs.targetLocations),
    excludedCategories: JSON.parse(prefs.excludedCategories),
    salaryMin: prefs.salaryMin,
    salaryMax: prefs.salaryMax,
  });
}
