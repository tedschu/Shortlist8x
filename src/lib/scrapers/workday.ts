import type { RawJob } from "@/types";

const LIMIT = 20;
const MAX_JOBS = 100; // cap to avoid fetching 500+ jobs on first run

interface WorkdayPosting {
  title: string;
  externalPath: string;
  locationsText: string;
  postedOn?: string;
  bulletFields?: string[];
}

export function parseWorkdayUrl(slug: string): {
  tenant: string;
  wdHost: string;
  sitePath: string;
  appliedFacets: Record<string, string[]>;
} | null {
  try {
    const url = new URL(slug.startsWith("http") ? slug : `https://${slug}`);
    if (!url.hostname.endsWith("myworkdayjobs.com")) return null;
    const tenant = url.hostname.split(".")[0];
    const pathSegments = url.pathname.split("/").filter(Boolean);
    // Skip locale prefix if present (e.g. "en-US", "en-GB")
    const localeRe = /^[a-z]{2}[-_][A-Z]{2}$/;
    const sitePath = localeRe.test(pathSegments[0]) ? pathSegments[1] : pathSegments[0];
    if (!tenant || !sitePath) return null;
    // Translate repeated query params (e.g. ?jobFamilyGroup=a&jobFamilyGroup=b)
    // into the appliedFacets format the Workday API expects.
    const appliedFacets: Record<string, string[]> = {};
    for (const [key, value] of url.searchParams.entries()) {
      if (!appliedFacets[key]) appliedFacets[key] = [];
      appliedFacets[key].push(value);
    }
    return { tenant, wdHost: url.hostname, sitePath, appliedFacets };
  } catch {
    return null;
  }
}

function parsePostedOn(str: string | undefined): Date | null {
  if (!str) return null;
  const lower = str.toLowerCase();
  if (lower.includes("today")) return new Date();
  const m = lower.match(/(\d+)\s+day/);
  if (m) {
    const d = new Date();
    d.setDate(d.getDate() - parseInt(m[1]));
    return d;
  }
  return null;
}

export async function scrapeWorkday(slug: string): Promise<RawJob[]> {
  const parsed = parseWorkdayUrl(slug);
  if (!parsed) {
    console.warn(`[workday] Cannot parse Workday URL: ${slug}`);
    return [];
  }

  const { tenant, wdHost, sitePath } = parsed;
  const apiUrl = `https://${wdHost}/wday/cxs/${tenant}/${sitePath}/jobs`;
  const jobs: RawJob[] = [];
  let offset = 0;

  while (jobs.length < MAX_JOBS) {
    let data: { total: number; jobPostings: WorkdayPosting[] };
    try {
      const res = await fetch(apiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
        },
        // Pass empty appliedFacets — URL query params (e.g. ?locations=xxx) are
        // frontend-only filters that don't map to the API's internal facet keys.
        // We always want all jobs for the company, not a filtered subset.
        body: JSON.stringify({ appliedFacets: {}, limit: LIMIT, offset, searchText: "" }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        console.warn(`[workday] HTTP ${res.status} for ${apiUrl} at offset ${offset}`);
        break;
      }
      data = await res.json();
    } catch (err) {
      console.warn(`[workday] Fetch error for ${apiUrl}:`, err);
      break;
    }

    const postings = data.jobPostings ?? [];
    for (const p of postings) {
      if (!p.title || !p.externalPath) continue; // skip malformed postings
      // Use the JR/requisition number from bulletFields as the stable external ID
      const externalId = p.bulletFields?.[0] ?? p.externalPath.split("/").pop() ?? p.externalPath;
      jobs.push({
        externalId,
        title: p.title,
        location: p.locationsText || null,
        department: null,
        descriptionHtml: null,
        url: `https://${wdHost}/${sitePath}${p.externalPath}`,
        postedAt: parsePostedOn(p.postedOn),
      });
    }

    if (jobs.length >= data.total || postings.length < LIMIT) break;
    offset += LIMIT;
  }

  console.log(`[workday] ${jobs.length} jobs for ${slug}`);
  return jobs;
}
