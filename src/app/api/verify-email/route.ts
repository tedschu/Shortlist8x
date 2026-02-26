import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const base = () => process.env.NEXTAUTH_URL ?? "http://localhost:3000";

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token");

  if (!token) {
    return NextResponse.redirect(new URL("/login?error=verification_failed", base()));
  }

  const user = await prisma.user.findFirst({
    where: {
      emailVerificationToken: token,
      emailVerificationExpiry: { gt: new Date() },
    },
  });

  if (!user) {
    return NextResponse.redirect(new URL("/login?error=verification_failed", base()));
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      emailVerified: new Date(),
      emailVerificationToken: null,
      emailVerificationExpiry: null,
    },
  });

  return NextResponse.redirect(new URL("/login?verified=1", base()));
}
