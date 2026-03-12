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
  let overrideUrl: string | undefined;
  try {
    const body = await request.json();
    slug = (body.slug ?? "").trim();
    overrideUrl = body.overrideUrl ? String(body.overrideUrl).trim() : undefined;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (!slug) {
    return NextResponse.json({ error: "slug is required" }, { status: 400 });
  }

  // If overrideUrl is provided, detect from the new URL but update records
  // matching the old slug. This lets the admin manually correct a saved URL.
  const result = await detectAtsFromUrl(overrideUrl ?? slug);

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: 422 });
  }

  const { atsType, slug: newSlug } = result;

  // When an overrideUrl is provided the admin is explicitly correcting a saved
  // URL, so update any record matching the old slug regardless of its current
  // atsType (e.g. a Greenhouse company with the wrong slug).
  // Without overrideUrl, only upgrade records that are still "manual".
  const changed = overrideUrl
    ? atsType !== "manual" || newSlug !== slug
    : atsType !== "manual";

  let updated = 0;
  if (changed) {
    const { count } = await prisma.company.updateMany({
      where: overrideUrl ? { slug } : { slug, atsType: "manual" },
      data: { atsType, slug: newSlug, lastScrapeWarning: null },
    });
    updated = count;
  }

  return NextResponse.json({ atsType, slug: newSlug, changed, updated });
}
