import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const digests = await prisma.digest.findMany({
    orderBy: { ranAt: "desc" },
    take: 50,
  });
  return NextResponse.json(digests);
}
