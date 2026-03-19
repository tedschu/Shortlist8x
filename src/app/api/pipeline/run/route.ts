import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { runPipeline } from "@/lib/pipeline/runPipeline";

export const maxDuration = 300; // 5 minutes — pipeline can take 60–120s

// Prevent concurrent pipeline runs
let isRunning = false;

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !session.user.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;
  const isAdmin = (session.user as { isAdmin?: boolean }).isAdmin;

  if (!isAdmin) {
    // Email verification check
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { emailVerified: true },
    });
    if (!user?.emailVerified) {
      return NextResponse.json(
        { error: "Please verify your email address before running the pipeline." },
        { status: 403 }
      );
    }

    // Daily rate limit (2 per UTC calendar day)
    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);
    const todayCount = await prisma.digest.count({
      where: { userId, ranAt: { gte: todayStart } },
    });
    if (todayCount >= 2) {
      return NextResponse.json(
        { error: "Daily limit reached. You can run up to 2 digests per day (resets at midnight UTC)." },
        { status: 429 }
      );
    }
  }

  if (isRunning) {
    return NextResponse.json(
      { error: "Pipeline is already running. Please wait for it to finish." },
      { status: 409 }
    );
  }

  isRunning = true;
  try {
    const result = await runPipeline(userId, session.user.email);
    return NextResponse.json({ ...result, status: "ok" });
  } catch (err) {
    return NextResponse.json(
      { error: String(err) },
      { status: 500 }
    );
  } finally {
    isRunning = false;
  }
}
