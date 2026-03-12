import type { RawJob } from "@/types";

interface BambooPosition {
  id: number | string;
  title: string;
  location?: { city?: string; state?: string; country?: string };
  departmentLabel?: string;
  datePosted?: string; // ISO date string
}

export async function scrapeBambooHR(slug: string): Promise<RawJob[]> {
  let res: Response;
  try {
    res = await fetch(`https://${slug}.bamboohr.com/careers/list`, {
      headers: { "User-Agent": "JobTracker/1.0" },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    console.warn(`[bamboohr] Fetch error for ${slug}:`, err);
    return [];
  }

  if (!res.ok) {
    console.warn(`[bamboohr] HTTP ${res.status} for ${slug}`);
    return [];
  }

  let data: { result?: BambooPosition[] };
  try {
    data = await res.json();
  } catch {
    console.warn(`[bamboohr] Non-JSON response for ${slug}`);
    return [];
  }

  const positions = data.result ?? [];
  console.log(`[bamboohr] ${positions.length} jobs for ${slug}`);

  return positions.map((p) => ({
    externalId: String(p.id),
    title: p.title,
    location:
      [p.location?.city, p.location?.state, p.location?.country]
        .filter(Boolean)
        .join(", ") || null,
    department: p.departmentLabel ?? null,
    descriptionHtml: null,
    url: `https://${slug}.bamboohr.com/careers/${p.id}`,
    postedAt: p.datePosted ? new Date(p.datePosted) : null,
  }));
}
