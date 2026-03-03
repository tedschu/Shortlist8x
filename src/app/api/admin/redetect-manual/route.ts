import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { detectAtsFromUrl } from "@/lib/detectAts";

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.isAdmin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let slug: string;
  try {
    const body = await request.json();
    slug = (body.slug ?? "").trim();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (!slug) {
    return NextResponse.json({ error: "slug is required" }, { status: 400 });
  }

  const result = await detectAtsFromUrl(slug);

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: 422 });
  }

  const { atsType, slug: newSlug } = result;
  const changed = atsType !== "manual";

  let updated = 0;
  if (changed) {
    const { count } = await prisma.company.updateMany({
      where: { slug, atsType: "manual" },
      data: { atsType, slug: newSlug },
    });
    updated = count;
  }

  return NextResponse.json({ atsType, slug: newSlug, changed, updated });
}
