import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateCandidateProfile } from "@/lib/pipeline/generateCandidateProfile";

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Find all users who have at least one resume or a preferences row,
  // but do not yet have a candidateProfile
  const usersWithResumes = await prisma.resume.findMany({
    distinct: ["userId"],
    select: { userId: true },
  });
  const usersWithPrefs = await prisma.preferences.findMany({
    where: { candidateProfile: null },
    select: { userId: true },
  });

  const eligibleUserIds = new Set([
    ...usersWithResumes.map((r) => r.userId),
    ...usersWithPrefs.map((p) => p.userId),
  ]);

  // Also exclude users who already have a profile
  const alreadyHaveProfile = await prisma.preferences.findMany({
    where: { candidateProfile: { not: null } },
    select: { userId: true },
  });
  for (const { userId } of alreadyHaveProfile) {
    eligibleUserIds.delete(userId);
  }

  const userIds = [...eligibleUserIds];
  const results: { userId: string; status: "ok" | "error"; error?: string }[] = [];

  for (const userId of userIds) {
    try {
      await generateCandidateProfile(userId);
      console.log(`[backfill-profiles] generated profile for ${userId}`);
      results.push({ userId, status: "ok" });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[backfill-profiles] failed for ${userId}:`, message);
      results.push({ userId, status: "error", error: message });
    }
  }

  return NextResponse.json({
    total: userIds.length,
    ok: results.filter((r) => r.status === "ok").length,
    errors: results.filter((r) => r.status === "error").length,
    results,
  });
}
