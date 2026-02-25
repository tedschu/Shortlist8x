import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ATS_TYPES } from "@/lib/constants";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const companies = await prisma.company.findMany({
    where: { userId: session.user.id },
    orderBy: { name: "asc" },
  });
  return NextResponse.json(companies);
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const { name, atsType, slug, isActive = true } = body;

  if (!name || !atsType || !slug) {
    return NextResponse.json(
      { error: "name, atsType, and slug are required" },
      { status: 400 }
    );
  }

  if (!ATS_TYPES.includes(atsType)) {
    return NextResponse.json(
      { error: `atsType must be one of: ${ATS_TYPES.join(", ")}` },
      { status: 400 }
    );
  }

  try {
    const company = await prisma.company.create({
      data: { name, atsType, slug: slug.toLowerCase().trim(), isActive, userId: session.user.id },
    });
    return NextResponse.json(company, { status: 201 });
  } catch (err: unknown) {
    if (
      err instanceof Error &&
      err.message.includes("Unique constraint failed")
    ) {
      return NextResponse.json(
        { error: "A company with that slug already exists" },
        { status: 409 }
      );
    }
    throw err;
  }
}
