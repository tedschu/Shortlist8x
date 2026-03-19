import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyUnsubscribeToken } from "@/lib/unsubscribeToken";

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const userId = searchParams.get("userId");
  const token = searchParams.get("token");

  if (!userId || !token || !verifyUnsubscribeToken(userId, token)) {
    return NextResponse.redirect(new URL("/unsubscribed?error=1", req.nextUrl.origin));
  }

  await prisma.preferences.updateMany({
    where: { userId },
    data: { scheduleEnabled: false },
  });

  return NextResponse.redirect(new URL("/unsubscribed", req.nextUrl.origin));
}
