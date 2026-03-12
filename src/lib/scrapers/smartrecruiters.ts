import type { RawJob } from "@/types";

interface SRPosting {
  id: string;
  name: string;
  location?: { city?: string; region?: string; country?: string };
  department?: { label?: string };
  releasedDate?: string; // ISO date string
}

export async function scrapeSmartRecruiters(slug: string): Promise<RawJob[]> {
  let res: Response;
  try {
    res = await fetch(
      `https://api.smartrecruiters.com/v1/companies/${slug}/postings?limit=100`,
      {
        headers: { "User-Agent": "JobTracker/1.0" },
        signal: AbortSignal.timeout(15_000),
      },
    );
  } catch (err) {
    console.warn(`[smartrecruiters] Fetch error for ${slug}:`, err);
    return [];
  }

  if (!res.ok) {
    console.warn(`[smartrecruiters] HTTP ${res.status} for ${slug}`);
    return [];
  }

  let data: { content?: SRPosting[] };
  try {
    data = await res.json();
  } catch {
    console.warn(`[smartrecruiters] Non-JSON response for ${slug}`);
    return [];
  }

  const postings = data.content ?? [];
  console.log(`[smartrecruiters] ${postings.length} jobs for ${slug}`);

  return postings.map((p) => ({
    externalId: p.id,
    title: p.name,
    location:
      [p.location?.city, p.location?.region, p.location?.country]
        .filter(Boolean)
        .join(", ") || null,
    department: p.department?.label ?? null,
    descriptionHtml: null,
    url: `https://jobs.smartrecruiters.com/${slug}/${p.id}`,
    postedAt: p.releasedDate ? new Date(p.releasedDate) : null,
  }));
}
