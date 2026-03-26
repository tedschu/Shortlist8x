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
  // Try the legacy board host first (content returned as HTML)
  let res = await fetch(`https://boards.greenhouse.io/${slug}/jobs?content=true`, {
    headers: { "User-Agent": "JobTracker/1.0" },
  });
  let entityEncoded = false;

  // Newer boards live under the public API host (content is HTML-entity-encoded).
  // Also fall back if the legacy host redirected away from greenhouse.io (some companies
  // configure Greenhouse to redirect to their own careers site, returning a 200 HTML page).
  const redirectedAway = res.url && !res.url.includes("greenhouse.io");
  if (res.status === 404 || redirectedAway) {
    res = await fetch(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`, {
      headers: { "User-Agent": "JobTracker/1.0" },
    });
    entityEncoded = true;
  }

  if (!res.ok) {
    throw new Error(`Greenhouse fetch failed for ${slug}: ${res.status} ${res.statusText}`);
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
