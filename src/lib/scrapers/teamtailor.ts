import type { RawJob } from "@/types";

export async function scrapeTeamtailor(slug: string): Promise<RawJob[]> {
  let res: Response;
  try {
    res = await fetch(`https://${slug}.teamtailor.com/jobs`, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; JobTracker/1.0)" },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    console.warn(`[teamtailor] Fetch error for ${slug}:`, err);
    return [];
  }

  if (!res.ok) {
    console.warn(`[teamtailor] HTTP ${res.status} for ${slug}`);
    return [];
  }

  const html = await res.text();

  // Teamtailor job links follow the pattern /jobs/{id}-{title-slug}
  // or /{lang}/jobs/{id}-{title-slug} for localised sites.
  const JOB_LINK_RE = /href="(\/(?:[a-z]{2}\/)?jobs\/(\d+)-([a-zA-Z0-9-]+))"/g;
  const seen = new Set<string>();
  const jobs: RawJob[] = [];
  let match: RegExpExecArray | null;

  while ((match = JOB_LINK_RE.exec(html)) !== null) {
    const [, path, id, titleSlug] = match;
    if (seen.has(id)) continue;
    seen.add(id);

    // Derive a readable title from the URL slug (Teamtailor generates slugs
    // directly from the job title, so this is ~100% accurate).
    const title = titleSlug
      .split("-")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");

    jobs.push({
      externalId: id,
      title,
      location: null,
      department: null,
      descriptionHtml: null,
      url: `https://${slug}.teamtailor.com${path}`,
      postedAt: null,
    });
  }

  console.log(`[teamtailor] ${jobs.length} jobs for ${slug}`);
  return jobs;
}
