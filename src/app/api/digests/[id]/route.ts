import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const { id } = await params;
  const digest = await prisma.digest.findUnique({
    where: { id: parseInt(id) },
    include: {
      digestJobs: {
        include: { job: { include: { company: true } } },
        orderBy: { relevanceScore: "desc" },
      },
    },
  });

  if (!digest) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json(digest);
}
