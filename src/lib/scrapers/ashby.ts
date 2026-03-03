import type { RawJob } from "@/types";

// Shape returned by the POST /posting-api/job-board endpoint
interface AshbyPostJob {
  id: string;
  title: string;
  isListed: boolean;
  publishedDate: string;
  departmentName: string | null;
  jobUrl: string;
  locationName: string | null;
  descriptionHtml: string | null;
}

interface AshbyPostResponse {
  results: AshbyPostJob[];
  moreDataAvailable: boolean;
  nextCursor: string | null;
}

// Shape returned by the GET /posting-api/job-board/{slug} endpoint
// (used by companies with embedded widgets that return 401/403 on POST)
interface AshbyGetJob {
  id: string;
  title: string;
  isListed: boolean;
  publishedAt: string;       // different field name from POST
  department: string | null; // different field name from POST
  jobUrl: string;
  location: string | null;   // different field name from POST
  descriptionHtml: string | null;
}

interface AshbyGetResponse {
  jobs: AshbyGetJob[];
}

function parsePostJobs(jobs: AshbyPostJob[]): RawJob[] {
  return jobs
    .filter((j) => j.isListed)
    .map((job) => ({
      externalId: job.id,
      title: job.title,
      location: job.locationName ?? null,
      department: job.departmentName ?? null,
      descriptionHtml: job.descriptionHtml ?? null,
      url: job.jobUrl,
      postedAt: job.publishedDate ? new Date(job.publishedDate) : null,
    }));
}

function parseGetJobs(jobs: AshbyGetJob[]): RawJob[] {
  return jobs
    .filter((j) => j.isListed)
    .map((job) => ({
      externalId: job.id,
      title: job.title,
      location: job.location ?? null,
      department: job.department ?? null,
      descriptionHtml: job.descriptionHtml ?? null,
      url: job.jobUrl,
      postedAt: job.publishedAt ? new Date(job.publishedAt) : null,
    }));
}

/**
 * Fallback 2: GET /posting-api/job-board/{slug}
 * Some companies' boards return 401/403 on the POST endpoint but work via GET.
 * Returns all jobs in a single response (no pagination).
 */
async function scrapeAshbyGet(slug: string): Promise<RawJob[] | null> {
  const res = await fetch(`https://api.ashbyhq.com/posting-api/job-board/${slug}`, {
    headers: { "User-Agent": "JobTracker/1.0" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) return null; // signal to try next fallback
  const data: AshbyGetResponse = await res.json();
  if (!Array.isArray(data.jobs)) return null;
  console.log(`[ashby] GET returned ${data.jobs.length} jobs for ${slug}`);
  return parseGetJobs(data.jobs);
}

/**
 * Fallback 3: scrape __NEXT_DATA__ from the hosted jobs page.
 * Returns [] (not null) on failure so it's always safe to await directly.
 */
async function scrapeAshbyHtml(slug: string): Promise<RawJob[]> {
  const res = await fetch(`https://jobs.ashbyhq.com/${slug}`, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; JobTracker/1.0)" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    console.warn(`[ashby] HTML fetch returned ${res.status} for ${slug} — returning empty`);
    return [];
  }
  const html = await res.text();
  const match = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!match) {
    console.warn(`[ashby] No __NEXT_DATA__ for ${slug} — board may be embedded-only`);
    return [];
  }

  let data: Record<string, unknown>;
  try {
    data = JSON.parse(match[1]);
  } catch {
    console.warn(`[ashby] Failed to parse __NEXT_DATA__ for ${slug}`);
    return [];
  }

  const pageProps = (data?.props as Record<string, unknown>)?.pageProps as Record<string, unknown> ?? {};
  const postings: AshbyPostJob[] =
    (pageProps.jobPostings as AshbyPostJob[]) ??
    ((pageProps.jobBoard as Record<string, unknown>)?.jobPostings as AshbyPostJob[]) ??
    ((pageProps.organization as Record<string, unknown>)?.jobPostings as AshbyPostJob[]) ??
    [];

  if (!Array.isArray(postings)) {
    console.warn(`[ashby] Unexpected __NEXT_DATA__ shape for ${slug}`);
    return [];
  }

  return parsePostJobs(postings);
}

export async function scrapeAshby(slug: string): Promise<RawJob[]> {
  const jobs: RawJob[] = [];
  let cursor: string | null = null;

  // 1. Try the POST API (standard, paginated)
  try {
    do {
      const body: Record<string, string> = { organizationHostedJobsPageName: slug };
      if (cursor) body.cursor = cursor;

      const res = await fetch("https://api.ashbyhq.com/posting-api/job-board", {
        method: "POST",
        headers: { "Content-Type": "application/json", "User-Agent": "JobTracker/1.0" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15_000),
      });

      if (res.status === 401 || res.status === 403) {
        // 2. Try the GET API (some embedded-widget boards only respond to GET)
        console.log(`[ashby] POST returned ${res.status} for ${slug} — trying GET variant`);
        const fromGet = await scrapeAshbyGet(slug);
        if (fromGet !== null) return fromGet;

        // 3. Fall back to HTML scrape
        console.log(`[ashby] GET also failed for ${slug} — trying HTML scrape`);
        return scrapeAshbyHtml(slug);
      }

      if (!res.ok) {
        throw new Error(`Ashby POST API failed for ${slug}: ${res.status} ${res.statusText}`);
      }

      const data: AshbyPostResponse = await res.json();
      jobs.push(...parsePostJobs(data.results));
      cursor = data.moreDataAvailable ? data.nextCursor : null;
    } while (cursor);

    console.log(`[ashby] POST returned ${jobs.length} jobs for ${slug}`);
    return jobs;
  } catch (err) {
    throw err;
  }
}
