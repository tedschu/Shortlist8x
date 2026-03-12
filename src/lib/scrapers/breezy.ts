import type { RawJob } from "@/types";

interface BreezyPosition {
  _id: string;
  name: string;
  location?: { city?: string; state?: string; country?: string; name?: string };
  department?: { name?: string };
  creation_date?: string; // ISO date string
}

export async function scrapeBreezy(slug: string): Promise<RawJob[]> {
  let res: Response;
  try {
    res = await fetch(
      `https://${slug}.breezy.hr/positions?state=published`,
      {
        headers: {
          "User-Agent": "JobTracker/1.0",
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(15_000),
      },
    );
  } catch (err) {
    console.warn(`[breezy] Fetch error for ${slug}:`, err);
    return [];
  }

  if (!res.ok) {
    console.warn(`[breezy] HTTP ${res.status} for ${slug}`);
    return [];
  }

  let positions: BreezyPosition[];
  try {
    positions = await res.json();
    if (!Array.isArray(positions)) {
      console.warn(`[breezy] Unexpected response shape for ${slug}`);
      return [];
    }
  } catch {
    console.warn(`[breezy] Non-JSON response for ${slug}`);
    return [];
  }

  console.log(`[breezy] ${positions.length} jobs for ${slug}`);

  return positions.map((p) => ({
    externalId: p._id,
    title: p.name,
    location:
      p.location?.name ||
      [p.location?.city, p.location?.state, p.location?.country]
        .filter(Boolean)
        .join(", ") ||
      null,
    department: p.department?.name ?? null,
    descriptionHtml: null,
    url: `https://${slug}.breezy.hr/p/${p._id}`,
    postedAt: p.creation_date ? new Date(p.creation_date) : null,
  }));
}
