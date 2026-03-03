import type { RawJob } from "@/types";

interface RecruiteeOffer {
  id: number;
  title: string;
  city?: string;
  department?: string;
  description?: string; // HTML
  careers_url: string;
  published_at?: string; // ISO datetime string
}

export async function scrapeRecruitee(slug: string): Promise<RawJob[]> {
  let res: Response;
  try {
    res = await fetch(`https://api.recruitee.com/c/${slug}/offers`, {
      headers: { "User-Agent": "JobTracker/1.0" },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    console.warn(`[recruitee] Fetch error for ${slug}:`, err);
    return [];
  }

  if (!res.ok) {
    console.warn(`[recruitee] HTTP ${res.status} for ${slug}`);
    return [];
  }

  let data: { offers?: RecruiteeOffer[] };
  try {
    data = await res.json();
  } catch {
    console.warn(`[recruitee] Non-JSON response for ${slug}`);
    return [];
  }

  const offers = data.offers ?? [];
  console.log(`[recruitee] ${offers.length} jobs for ${slug}`);

  return offers.map((o) => ({
    externalId: String(o.id),
    title: o.title,
    location: o.city ?? null,
    department: o.department ?? null,
    descriptionHtml: o.description ?? null,
    url: o.careers_url,
    postedAt: o.published_at ? new Date(o.published_at) : null,
  }));
}
