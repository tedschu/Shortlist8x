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

  // Newer boards live under the public API host (content is HTML-entity-encoded)
  if (res.status === 404) {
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

export function htmlToText(html: string): string {
  const root = parseHtml(html);
  return root.textContent.replace(/\s+/g, " ").trim();
}
