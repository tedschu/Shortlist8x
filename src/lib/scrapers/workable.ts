import type { RawJob } from "@/types";

interface WorkableJob {
  shortcode: string;
  title: string;
  city?: string;
  state?: string;
  country?: string;
  department?: string;
  published_on?: string; // ISO date string e.g. "2024-01-15"
}

export async function scrapeWorkable(slug: string): Promise<RawJob[]> {
  let res: Response;
  try {
    res = await fetch(
      `https://apply.workable.com/api/v1/widget/accounts/${slug}`,
      {
        headers: { "User-Agent": "JobTracker/1.0" },
        signal: AbortSignal.timeout(15_000),
      },
    );
  } catch (err) {
    console.warn(`[workable] Fetch error for ${slug}:`, err);
    return [];
  }

  if (!res.ok) {
    console.warn(`[workable] HTTP ${res.status} for ${slug}`);
    return [];
  }

  let data: { jobs?: WorkableJob[] };
  try {
    data = await res.json();
  } catch {
    console.warn(`[workable] Non-JSON response for ${slug}`);
    return [];
  }

  const jobs = data.jobs ?? [];
  console.log(`[workable] ${jobs.length} jobs for ${slug}`);

  return jobs.map((j) => ({
    externalId: j.shortcode,
    title: j.title,
    location: [j.city, j.state, j.country].filter(Boolean).join(", ") || null,
    department: j.department ?? null,
    descriptionHtml: null,
    url: `https://apply.workable.com/${slug}/j/${j.shortcode}`,
    postedAt: j.published_on ? new Date(j.published_on) : null,
  }));
}
