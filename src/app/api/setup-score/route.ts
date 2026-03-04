import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { computeSetupScore } from "@/lib/setupScore";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;

  const [prefs, companyCount, resumeCount, ratedJobCount] = await Promise.all([
    prisma.preferences.findUnique({ where: { userId } }),
    prisma.company.count({ where: { isActive: true, userId } }),
    prisma.resume.count({ where: { userId } }),
    prisma.digestJob.count({ where: { digest: { userId }, rating: { not: null } } }),
  ]);

  const targetRoles = prefs ? JSON.parse(prefs.targetRoles) : [];
  const seniorityLevels = prefs ? JSON.parse(prefs.seniorityLevels) : [];
  const keywords = prefs ? JSON.parse(prefs.keywords) : [];

  const score = computeSetupScore({
    resumeCount,
    companyCount,
    targetRoles,
    seniorityLevels,
    keywords,
    scheduleEnabled: prefs?.scheduleEnabled ?? false,
    ratedJobCount,
  });

  return NextResponse.json({ total: score.total });
}
