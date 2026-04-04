import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const prefs = await prisma.preferences.findUnique({ where: { userId: session.user.id } });
  return NextResponse.json({
    enabled: prefs?.scheduleEnabled ?? false,
    cadence: prefs?.scheduleCadence ?? "daily_weekdays",
    hour: prefs?.scheduleHour ?? 9,
  });
}

export async function PUT(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { enabled, cadence, hour } = await req.json();
    const userId = session.user.id;

    // Can't enable scheduling without at least one company and some preferences
    if (enabled) {
      const [companyCount, prefs] = await Promise.all([
        prisma.company.count({ where: { isActive: true, userId } }),
        prisma.preferences.findUnique({ where: { userId }, select: { targetRoles: true, keywords: true, seniorityLevels: true } }),
      ]);
      const hasPreferences = !!(
        (prefs ? JSON.parse(prefs.targetRoles) : []).length > 0 ||
        (prefs ? JSON.parse(prefs.keywords) : []).length > 0 ||
        (prefs ? JSON.parse(prefs.seniorityLevels) : []).length > 0
      );
      if (!companyCount || !hasPreferences) {
        return NextResponse.json(
          { error: "Add at least one company and set your preferences before enabling scheduling." },
          { status: 422 }
        );
      }
    }
    await prisma.preferences.upsert({
      where: { userId },
      update: { scheduleEnabled: !!enabled, scheduleCadence: cadence, scheduleHour: Number(hour) },
      create: { userId, scheduleEnabled: !!enabled, scheduleCadence: cadence, scheduleHour: Number(hour) },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[schedule PUT]", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
