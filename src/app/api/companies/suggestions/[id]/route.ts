import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

export async function DELETE(_req: Request, { params }: Params) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const suggestionId = parseInt(id);
  if (isNaN(suggestionId)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  // userId check ensures users can only delete their own suggestions
  await prisma.suggestedCompany.deleteMany({
    where: { id: suggestionId, userId: session.user.id },
  });

  return NextResponse.json({ ok: true });
}
