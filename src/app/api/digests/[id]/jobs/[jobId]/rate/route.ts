import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string; jobId: string }> };

const VALID_RATINGS = new Set(["poor", "ok", "great"]);

export async function PATCH(req: Request, { params }: Params) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, jobId } = await params;
  const digestId = parseInt(id);
  const jobIdNum = parseInt(jobId);

  if (isNaN(digestId) || isNaN(jobIdNum)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  // Verify the digest belongs to the current user
  const digest = await prisma.digest.findFirst({ where: { id: digestId, userId: session.user.id } });
  if (!digest) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await req.json().catch(() => null);
  const rating: unknown = body?.rating;
  const ratingNote: unknown = body?.ratingNote;

  // Validate rating if provided
  if (rating !== undefined && rating !== null && (typeof rating !== "string" || !VALID_RATINGS.has(rating))) {
    return NextResponse.json(
      { error: "rating must be 'poor', 'ok', 'great', or null" },
      { status: 400 }
    );
  }

  // Validate ratingNote if provided
  if (ratingNote !== undefined && ratingNote !== null && typeof ratingNote !== "string") {
    return NextResponse.json({ error: "ratingNote must be a string or null" }, { status: 400 });
  }

  const data: { rating?: string | null; ratingNote?: string | null } = {};
  if (rating !== undefined) data.rating = rating as string | null;
  if (ratingNote !== undefined) data.ratingNote = (ratingNote as string | null) || null;

  let updated;
  try {
    updated = await prisma.digestJob.updateMany({
      where: { digestId, jobId: jobIdNum },
      data,
    });
  } catch (err) {
    console.error("[rate] Prisma error:", err);
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }

  if (updated.count === 0) {
    return NextResponse.json({ error: "DigestJob not found" }, { status: 404 });
  }

  // Track when the user last rated a job so the scheduler knows whether to refresh insights
  if (data.rating !== undefined) {
    await prisma.preferences.upsert({
      where: { userId: session.user.id },
      update: { lastRatingAt: new Date() },
      create: {
        userId: session.user.id,
        targetRoles: "[]",
        keywords: "[]",
        seniorityLevels: "[]",
        targetLocations: "[]",
        excludedCategories: "[]",
        lastRatingAt: new Date(),
      },
    });
  }

  return NextResponse.json({ ok: true });
}
