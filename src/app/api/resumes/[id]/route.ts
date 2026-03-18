import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateCandidateProfile } from "@/lib/pipeline/generateCandidateProfile";

type Params = { params: Promise<{ id: string }> };

export async function DELETE(_req: Request, { params }: Params) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  try {
    const result = await prisma.resume.deleteMany({
      where: { id: parseInt(id), userId: session.user.id },
    });
    if (result.count === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
    generateCandidateProfile(session.user.id).catch((e) =>
      console.error("[profile] regen after resume delete failed:", e)
    );
    return new NextResponse(null, { status: 204 });
  } catch (err: unknown) {
    if (err instanceof Error && err.message.includes("Record to delete does not exist")) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    throw err;
  }
}
