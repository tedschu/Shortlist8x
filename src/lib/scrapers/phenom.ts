import type { RawJob } from "@/types";

interface PhenomJob {
  jobSeqNo: string;
  title: string;
  cityState?: string;
  location?: string;
  category?: string;
  postedDate?: string; // ISO e.g. "2026-02-05T00:00:00.000+0000"
  applyUrl?: string;
  descriptionTeaser?: string;
}

/** Extract the jobs array from a Phenom career page HTML response. */
function parseJobsFromHtml(html: string): { jobs: PhenomJob[]; total: number } {
  const marker = '"data":{"jobs":[';
  const idx = html.indexOf(marker);
  if (idx === -1) return { jobs: [], total: 0 };

  const arrPos = idx + marker.length - 1;
  let depth = 0;
  let end = arrPos;
  for (let i = arrPos; i < html.length; i++) {
    const ch = html[i];
    if (ch === "[" || ch === "{") depth++;
    else if (ch === "]" || ch === "}") {
      depth--;
      if (depth === 0) { end = i + 1; break; }
    }
  }

  const totalMatch = html.match(/"totalHits":(\d+)/);
  const total = totalMatch ? parseInt(totalMatch[1], 10) : 0;

  try {
    const jobs = JSON.parse(html.slice(arrPos, end)) as PhenomJob[];
    return { jobs, total };
  } catch {
    return { jobs: [], total: 0 };
  }
}

/**
 * Phenom People career site scraper.
 * slug = full search-results URL, e.g. https://jobs.bmo.com/us/en/search-results
 * The page embeds job data as JSON in the HTML (eagerLoadRefineSearch block),
 * paginated via ?size=100&from=N query params.
 */
export async function scrapePhenom(slug: string): Promise<RawJob[]> {
  const PAGE_SIZE = 100;
  const allJobs: RawJob[] = [];

  // Build base URL — strip existing size/from params to avoid conflicts
  let baseUrl: string;
  try {
    const u = new URL(slug);
    u.searchParams.delete("size");
    u.searchParams.delete("from");
    baseUrl = u.toString();
  } catch {
    baseUrl = slug;
  }

  const sep = baseUrl.includes("?") ? "&" : "?";

  // Fetch first page to get total
  let firstHtml: string;
  try {
    const res = await fetch(`${baseUrl}${sep}size=${PAGE_SIZE}&from=0`, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; JobTracker/1.0)" },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      console.warn(`[phenom] HTTP ${res.status} for ${slug}`);
      return [];
    }
    firstHtml = await res.text();
  } catch (err) {
    console.warn(`[phenom] Fetch error for ${slug}:`, err);
    return [];
  }

  const { jobs: firstPage, total } = parseJobsFromHtml(firstHtml);
  if (firstPage.length === 0) {
    console.warn(`[phenom] No eagerLoadRefineSearch data found for ${slug}`);
    return [];
  }

  allJobs.push(...firstPage.map(toRawJob));
  console.log(`[phenom] Page 1: ${firstPage.length} jobs (total: ${total}) for ${slug}`);

  // Fetch remaining pages
  const totalPages = Math.ceil(total / PAGE_SIZE);
  for (let page = 1; page < totalPages; page++) {
    const from = page * PAGE_SIZE;
    try {
      const res = await fetch(`${baseUrl}${sep}size=${PAGE_SIZE}&from=${from}`, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; JobTracker/1.0)" },
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) break;
      const html = await res.text();
      const { jobs } = parseJobsFromHtml(html);
      if (jobs.length === 0) break;
      allJobs.push(...jobs.map(toRawJob));
      console.log(`[phenom] Page ${page + 1}: ${jobs.length} jobs for ${slug}`);
    } catch (err) {
      console.warn(`[phenom] Error on page ${page + 1}:`, err);
      break;
    }
  }

  console.log(`[phenom] Total: ${allJobs.length} jobs for ${slug}`);
  return allJobs;
}

function toRawJob(j: PhenomJob): RawJob {
  return {
    externalId: j.jobSeqNo,
    title: j.title,
    location: j.cityState ?? j.location ?? null,
    department: j.category ?? null,
    descriptionHtml: j.descriptionTeaser ? `<p>${j.descriptionTeaser}</p>` : null,
    url: j.applyUrl ?? null,
    postedAt: j.postedDate ? new Date(j.postedDate) : null,
  };
}
