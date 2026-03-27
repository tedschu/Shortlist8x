import { parse as parseHtml } from "node-html-parser";
import he from "he";
import type { RawJob } from "@/types";

interface GreenhouseJob {
  id: number;
  title: string;
  location: { name: string } | null;
  departments: { name: string }[];
  content: string; // HTML description — only present with ?content=true
  absolute_url: string;
  updated_at: string;
}

interface GreenhouseResponse {
  jobs: GreenhouseJob[];
}

export async function scrapeGreenhouse(slug: string): Promise<RawJob[]> {
  // slug may be "boardSlug" (all jobs) or "boardSlug?offices[]=ID&departments[]=ID" (filtered).
  const qIdx = slug.indexOf("?");
  if (qIdx !== -1) {
    const boardSlug = slug.slice(0, qIdx);
    const params = new URLSearchParams(slug.slice(qIdx + 1));
    const officeIds = params.getAll("offices[]").map(Number).filter(Boolean);
    const departmentIds = params.getAll("departments[]").map(Number).filter(Boolean);
    if (officeIds.length > 0 || departmentIds.length > 0) {
      return scrapeGreenhouseFiltered(boardSlug, officeIds, departmentIds);
    }
  }

  const boardSlug = qIdx !== -1 ? slug.slice(0, qIdx) : slug;

  // Try the legacy board host first (content returned as HTML)
  let res = await fetch(`https://boards.greenhouse.io/${boardSlug}/jobs?content=true`, {
    headers: { "User-Agent": "JobTracker/1.0" },
  });
  let entityEncoded = false;

  // Newer boards live under the public API host (content is HTML-entity-encoded).
  // Also fall back if the legacy host redirected away from greenhouse.io (some companies
  // configure Greenhouse to redirect to their own careers site, returning a 200 HTML page).
  const redirectedAway = res.url && !res.url.includes("greenhouse.io");
  if (res.status === 404 || redirectedAway) {
    res = await fetch(`https://boards-api.greenhouse.io/v1/boards/${boardSlug}/jobs?content=true`, {
      headers: { "User-Agent": "JobTracker/1.0" },
    });
    entityEncoded = true;
  }

  if (!res.ok) {
    throw new Error(`Greenhouse fetch failed for ${boardSlug}: ${res.status} ${res.statusText}`);
  }

  const data: GreenhouseResponse = await res.json();

  return data.jobs.map((job): RawJob => ({
    externalId: String(job.id),
    title: job.title,
    location: job.location?.name ?? null,
    department: job.departments?.[0]?.name ?? null,
    descriptionHtml: job.content
      ? entityEncoded ? he.decode(job.content) : job.content
      : null,
    url: job.absolute_url,
    postedAt: job.updated_at ? new Date(job.updated_at) : null,
  }));
}

/** Fetch only jobs belonging to specific office or department IDs. */
async function scrapeGreenhouseFiltered(
  boardSlug: string,
  officeIds: number[],
  departmentIds: number[],
): Promise<RawJob[]> {
  const apiBase = `https://boards-api.greenhouse.io/v1/boards/${boardSlug}`;
  const signal = AbortSignal.timeout(15_000);
  const jobIds = new Set<number>();

  if (officeIds.length > 0) {
    const res = await fetch(`${apiBase}/offices`, { headers: { "User-Agent": "JobTracker/1.0" }, signal });
    if (res.ok) {
      const data: { offices: Array<{ id: number; departments: Array<{ jobs?: Array<{ id: number }> }> }> } = await res.json();
      for (const office of data.offices) {
        if (officeIds.includes(office.id)) {
          for (const dept of office.departments) {
            for (const job of dept.jobs ?? []) jobIds.add(job.id);
          }
        }
      }
    }
  }

  if (departmentIds.length > 0) {
    const res = await fetch(`${apiBase}/departments`, { headers: { "User-Agent": "JobTracker/1.0" }, signal });
    if (res.ok) {
      const data: { departments: Array<{ id: number; jobs?: Array<{ id: number }> }> } = await res.json();
      for (const dept of data.departments) {
        if (departmentIds.includes(dept.id)) {
          for (const job of dept.jobs ?? []) jobIds.add(job.id);
        }
      }
    }
  }

  if (jobIds.size === 0) return [];

  // Fetch each job individually to get full content
  const jobs: RawJob[] = [];
  for (const jobId of jobIds) {
    try {
      const res = await fetch(`${apiBase}/jobs/${jobId}?content=true`, {
        headers: { "User-Agent": "JobTracker/1.0" },
        signal: AbortSignal.timeout(8_000),
      });
      if (!res.ok) continue;
      const job: GreenhouseJob = await res.json();
      jobs.push({
        externalId: String(job.id),
        title: job.title,
        location: job.location?.name ?? null,
        department: job.departments?.[0]?.name ?? null,
        descriptionHtml: job.content ? he.decode(job.content) : null,
        url: job.absolute_url,
        postedAt: job.updated_at ? new Date(job.updated_at) : null,
      });
    } catch {
      // skip individual job failures
    }
  }

  console.log(`[greenhouse] ${jobs.length} filtered jobs for ${boardSlug} (offices:${officeIds} depts:${departmentIds})`);
  return jobs;
}

// Priority-ordered selectors for finding the main job description content region.
// If any selector yields > 300 chars of text, we use that instead of the full page.
const CONTENT_SELECTORS = [
  "main",
  "article",
  "[role=main]",
  "#job-description",
  "#jobDescription",
  ".job-description",
  ".posting-description",
  ".career-detail",
  "[data-testid*='description']",
  "[data-testid*='job-content']",
  "[data-cy*='description']",
  "[class*='jobDescription']",
  "[class*='job-description']",
];

export function htmlToText(html: string): string {
  const root = parseHtml(html);
  // Strip chrome elements that are never relevant to the job description
  root.querySelectorAll("script, style, noscript, header, nav, footer").forEach((el) => el.remove());

  // Prefer a focused content region over full-page text
  for (const sel of CONTENT_SELECTORS) {
    const el = root.querySelector(sel);
    if (el) {
      const text = el.textContent.replace(/\s+/g, " ").trim();
      if (text.length > 300) return text;
    }
  }

  // Full-page fallback — still much better after chrome removal above
  return root.textContent.replace(/<!DOCTYPE[^>]*>/gi, "").replace(/\s+/g, " ").trim();
}
