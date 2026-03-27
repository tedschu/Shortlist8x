import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ATS_TYPES } from "@/lib/constants";

/** Normalize a raw user-typed URL: lowercase hostname, strip www., strip hash.
 *  Query params are preserved — a filtered URL (e.g. ?offices[]=123) is a
 *  distinct entry from the unfiltered board URL. */
function normalizeSourceUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.startsWith("http") ? rawUrl : `https://${rawUrl}`);
    u.hostname = u.hostname.toLowerCase().replace(/^www\./, "");
    u.hash = "";
    return u.toString().replace(/\/$/, "");
  } catch {
    return rawUrl.toLowerCase().replace(/^www\./, "").replace(/#.*$/, "").replace(/\/$/, "");
  }
}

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
  const { name, atsType, slug, isActive = true, sourceUrl } = body;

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
      data: {
        name,
        atsType,
        slug: normalizeSlug(slug),
        isActive,
        userId: session.user.id,
        sourceUrl: sourceUrl ? normalizeSourceUrl(sourceUrl) : null,
      },
    });
    return NextResponse.json(company, { status: 201 });
  } catch (err: unknown) {
    if (
      err instanceof Error &&
      err.message.includes("Unique constraint failed")
    ) {
      return NextResponse.json(
        { error: "You've already added a company with this job board URL." },
        { status: 409 }
      );
    }
    throw err;
  }
}
