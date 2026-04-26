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

/** Deterministic hour 7–10 based on userId — spreads digest send times across the morning. */
function staggeredHour(userId: string): number {
  const hash = [...userId].reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return 7 + (hash % 4);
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
  const body: ParsedPreferences & { activateSchedule?: boolean } = await request.json();
  const { activateSchedule, ...prefsBody } = body;
  const data = serialize(prefsBody);
  const userId = session.user.id;

  const scheduleUpdate = activateSchedule
    ? { scheduleEnabled: true, scheduleCadence: "daily_weekdays", scheduleHour: staggeredHour(userId) }
    : {};

  const prefs = await prisma.preferences.upsert({
    where: { userId },
    update: { ...data, ...scheduleUpdate },
    create: { userId, ...data, ...scheduleUpdate },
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
    scheduleActivated: !!activateSchedule,
  });
}
