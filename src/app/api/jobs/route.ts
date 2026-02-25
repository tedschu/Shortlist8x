import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const companyId = searchParams.get("companyId");
  const minScore = searchParams.get("minScore");
  const prefiltered = searchParams.get("prefiltered");

  const jobs = await prisma.job.findMany({
    where: {
      ...(companyId ? { companyId: parseInt(companyId) } : {}),
      ...(minScore ? { relevanceScore: { gte: parseInt(minScore) } } : {}),
      ...(prefiltered !== null ? { isPrefiltered: prefiltered === "true" } : {}),
    },
    include: { company: { select: { id: true, name: true } } },
    orderBy: [{ scrapedAt: "desc" }],
    take: 200,
  });

  return NextResponse.json(jobs);
}
