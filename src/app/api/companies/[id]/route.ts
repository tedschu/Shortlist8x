import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ATS_TYPES } from "@/lib/constants";

type Params = { params: Promise<{ id: string }> };

/** Lowercase only the hostname; preserve path and query string case. */
function normalizeSlug(slug: string): string {
  const trimmed = slug.trim();
  try {
    const u = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    u.hostname = u.hostname.toLowerCase();
    return trimmed.startsWith("http") ? u.toString() : u.toString().replace(/^https?:\/\//, "");
  } catch {
    return trimmed.toLowerCase();
  }
}

export async function GET(_req: Request, { params }: Params) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const company = await prisma.company.findFirst({
    where: { id: parseInt(id), userId: session.user.id },
  });
  if (!company) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json(company);
}

export async function PUT(request: Request, { params }: Params) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const body = await request.json();
  const { name, atsType, slug, isActive, urlVerified } = body;

  if (atsType && !ATS_TYPES.includes(atsType)) {
    return NextResponse.json(
      { error: `atsType must be one of: ${ATS_TYPES.join(", ")}` },
      { status: 400 }
    );
  }

  try {
    const company = await prisma.company.updateMany({
      where: { id: parseInt(id), userId: session.user.id },
      data: {
        ...(name !== undefined && { name }),
        ...(atsType !== undefined && { atsType }),
        ...(slug !== undefined && { slug: normalizeSlug(slug) }),
        ...(isActive !== undefined && { isActive }),
        ...(urlVerified !== undefined && { urlVerified }),
      },
    });
    if (company.count === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const updated = await prisma.company.findUnique({ where: { id: parseInt(id) } });
    return NextResponse.json(updated);
  } catch (err: unknown) {
    if (err instanceof Error && err.message.includes("Record to update not found")) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    throw err;
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  try {
    const result = await prisma.company.deleteMany({ where: { id: parseInt(id), userId: session.user.id } });
    if (result.count === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return new NextResponse(null, { status: 204 });
  } catch (err: unknown) {
    if (err instanceof Error && err.message.includes("Record to delete does not exist")) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    throw err;
  }
}
