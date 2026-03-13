import type { RawJob } from "@/types";

// iCIMS public job search endpoint — no auth required.
// Slug is the tenant subdomain, e.g. "acme" from acme.icims.com.
const LIMIT = 100;

interface IcimsJob {
  id: number;
  jobtitle: string;
  joblocation?: { locationname?: string };
  category?: { categoryname?: string };
}

export async function scrapeIcims(slug: string): Promise<RawJob[]> {
  const tenant = slug.replace(/\.icims\.com$/, "");
  const baseHost = `${tenant}.icims.com`;
  const jobs: RawJob[] = [];
  let offset = 0;

  while (true) {
    const url = `https://${baseHost}/jobs/search?ics=json&iis=Indeed&field_jsch_status=Active&numresults=${LIMIT}&startrow=${offset}`;
    let data: { searchResults?: IcimsJob[]; hits?: number };
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; JobTracker/1.0)" },
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        console.warn(`[icims] HTTP ${res.status} for ${baseHost} at offset ${offset}`);
        break;
      }
      data = await res.json();
    } catch (err) {
      console.warn(`[icims] Fetch error for ${baseHost}:`, err);
      break;
    }

    const results = data.searchResults ?? [];
    for (const j of results) {
      jobs.push({
        externalId: String(j.id),
        title: j.jobtitle,
        location: j.joblocation?.locationname ?? null,
        department: j.category?.categoryname ?? null,
        descriptionHtml: null,
        url: `https://${baseHost}/jobs/${j.id}/job`,
        postedAt: null,
      });
    }

    if (results.length < LIMIT) break;
    offset += LIMIT;

    // Safety cap
    if (jobs.length >= 500) break;
  }

  console.log(`[icims] ${jobs.length} jobs for ${baseHost}`);
  return jobs;
}
