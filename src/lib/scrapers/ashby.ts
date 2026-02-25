import type { RawJob } from "@/types";

interface AshbyJob {
  id: string;
  title: string;
  isListed: boolean;
  publishedDate: string;
  departmentName: string | null;
  jobUrl: string;
  locationName: string | null;
  descriptionHtml: string | null;
}

interface AshbyResponse {
  results: AshbyJob[];
  moreDataAvailable: boolean;
  nextCursor: string | null;
}

function parseRawJobs(jobs: AshbyJob[]): RawJob[] {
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

/** Fallback: parse job postings from Ashby's embedded __NEXT_DATA__ JSON */
async function scrapeAshbyHtml(slug: string): Promise<RawJob[]> {
  const res = await fetch(`https://jobs.ashbyhq.com/${slug}`, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; JobTracker/1.0)" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    throw new Error(`Ashby HTML fetch failed for ${slug}: ${res.status} ${res.statusText}`);
  }
  const html = await res.text();
  const match = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!match) throw new Error(`Ashby HTML: no __NEXT_DATA__ found for ${slug}`);

  const data = JSON.parse(match[1]);
  // Ashby's Next.js app embeds jobs under several possible paths
  const pageProps = data?.props?.pageProps ?? {};
  const postings: AshbyJob[] =
    pageProps.jobPostings ??
    pageProps.jobBoard?.jobPostings ??
    pageProps.organization?.jobPostings ??
    [];

  if (!Array.isArray(postings)) {
    throw new Error(`Ashby HTML: unexpected __NEXT_DATA__ shape for ${slug}`);
  }

  return parseRawJobs(postings);
}

export async function scrapeAshby(slug: string): Promise<RawJob[]> {
  const jobs: RawJob[] = [];
  let cursor: string | null = null;

  // Try the official posting API first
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
        console.log(`[ashby] API returned ${res.status} for ${slug} — falling back to HTML scrape`);
        return scrapeAshbyHtml(slug);
      }

      if (!res.ok) {
        throw new Error(`Ashby API fetch failed for ${slug}: ${res.status} ${res.statusText}`);
      }

      const data: AshbyResponse = await res.json();
      jobs.push(...parseRawJobs(data.results));
      cursor = data.moreDataAvailable ? data.nextCursor : null;
    } while (cursor);

    return jobs;
  } catch (err) {
    // If the API threw (not a handled status), rethrow — don't silently fall back
    if (err instanceof Error && err.message.includes("HTML")) throw err;
    throw err;
  }
}
