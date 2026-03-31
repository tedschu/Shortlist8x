import type { RawJob } from "@/types";

interface LeverPosting {
  id: string;
  text: string; // job title
  categories: {
    location: string;
    department: string;
    team: string;
  };
  descriptionPlain: string;
  description: string; // HTML
  hostedUrl: string;
  createdAt: number; // Unix timestamp in ms
}

export async function scrapelever(slug: string): Promise<RawJob[]> {
  const url = `https://api.lever.co/v0/postings/${slug}?mode=json`;

  let res: Response;
  try {
    res = await fetch(url, {
      headers: { "User-Agent": "JobTracker/1.0" },
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    // Retry once with a longer timeout before giving up
    res = await fetch(url, {
      headers: { "User-Agent": "JobTracker/1.0" },
      signal: AbortSignal.timeout(30_000),
    });
  }

  if (!res.ok) {
    throw new Error(`Lever fetch failed for ${slug}: ${res.status} ${res.statusText}`);
  }

  const data: LeverPosting[] = await res.json();

  return data.map((job): RawJob => ({
    externalId: job.id,
    title: job.text,
    location: job.categories?.location ?? null,
    department: job.categories?.department ?? job.categories?.team ?? null,
    descriptionHtml: job.description ?? null,
    url: job.hostedUrl,
    postedAt: job.createdAt ? new Date(job.createdAt) : null,
  }));
}
