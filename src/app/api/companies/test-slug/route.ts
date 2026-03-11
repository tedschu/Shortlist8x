import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { parseWorkdayUrl } from "@/lib/scrapers/workday";

function throwForStatus(status: number) {
  if (status === 401 || status === 403 || status === 429) throw new Error("BLOCKED");
  if (status === 404) throw new Error("NOT_FOUND");
  throw new Error(`HTTP ${status}`);
}

async function testGreenhouse(slug: string): Promise<number> {
  // Try legacy board host first (no content=true to keep it fast)
  let res = await fetch(`https://boards.greenhouse.io/${slug}/jobs`, {
    headers: { "User-Agent": "JobTracker/1.0" },
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 404) {
    res = await fetch(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`, {
      headers: { "User-Agent": "JobTracker/1.0" },
      signal: AbortSignal.timeout(10_000),
    });
  }
  if (!res.ok) throwForStatus(res.status);
  const data = await res.json();
  return Array.isArray(data.jobs) ? data.jobs.length : 0;
}

async function testLever(slug: string): Promise<number> {
  const res = await fetch(`https://api.lever.co/v0/postings/${slug}?mode=json`, {
    headers: { "User-Agent": "JobTracker/1.0" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throwForStatus(res.status);
  const data = await res.json();
  return Array.isArray(data) ? data.length : 0;
}

async function testAshby(slug: string): Promise<number> {
  const res = await fetch("https://api.ashbyhq.com/posting-api/job-board", {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "JobTracker/1.0" },
    body: JSON.stringify({ organizationHostedJobsPageName: slug }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throwForStatus(res.status);
  const data = await res.json();
  return Array.isArray(data.results) ? data.results.filter((j: { isListed?: boolean }) => j.isListed !== false).length : 0;
}

async function testWorkable(slug: string): Promise<number> {
  const res = await fetch(
    `https://apply.workable.com/api/v1/widget/accounts/${slug}`,
    {
      headers: { "User-Agent": "JobTracker/1.0" },
      signal: AbortSignal.timeout(10_000),
    }
  );
  if (!res.ok) throwForStatus(res.status);
  const data = await res.json();
  return Array.isArray(data.jobs) ? data.jobs.length : 0;
}

async function testRecruitee(slug: string): Promise<number> {
  const res = await fetch(`https://api.recruitee.com/c/${slug}/offers`, {
    headers: { "User-Agent": "JobTracker/1.0" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throwForStatus(res.status);
  const data = await res.json();
  return Array.isArray(data.offers) ? data.offers.length : 0;
}

async function testWorkday(slug: string): Promise<number> {
  const parsed = parseWorkdayUrl(slug);
  if (!parsed) throw new Error("Invalid Workday URL");
  const { tenant, wdHost, sitePath, appliedFacets } = parsed;
  const res = await fetch(`https://${wdHost}/wday/cxs/${tenant}/${sitePath}/jobs`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify({ appliedFacets, limit: 1, offset: 0, searchText: "" }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throwForStatus(res.status);
  const data = await res.json();
  return typeof data.total === "number" ? data.total : 0;
}

async function testPhenom(slug: string): Promise<number> {
  const url = slug.startsWith("http") ? slug : `https://${slug}`;
  const sep = url.includes("?") ? "&" : "?";
  const res = await fetch(`${url}${sep}size=1`, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; JobTracker/1.0)" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throwForStatus(res.status);
  const html = await res.text();
  const totalMatch = html.match(/"totalHits":(\d+)/);
  if (!totalMatch) throw new Error("No Phenom job data found on this page");
  return parseInt(totalMatch[1], 10);
}

async function testManual(slug: string): Promise<number> {
  const url = slug.startsWith("http") ? slug : `https://${slug}`;

  let res: Response;
  try {
    res = await fetch(url, {
      redirect: "follow",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; JobTracker/1.0)" },
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new Error("Could not reach that URL — check that it's correct and publicly accessible");
  }

  if (res.status === 401 || res.status === 403 || res.status === 429) {
    throw new Error("BLOCKED");
  }
  if (res.status === 404) {
    throw new Error("NOT_FOUND");
  }
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  const html = await res.text();

  // JSON-LD JobPosting structured data
  const jsonLdMatches = html.match(/"@type"\s*:\s*"JobPosting"/gi) ?? [];
  if (jsonLdMatches.length > 0) return jsonLdMatches.length;

  // Count job links by requiring a job-related keyword in the path before a numeric ID.
  // This filters out false positives like press article links (e.g. fastcompany.com/90719976/...)
  // and asset URLs with year-based paths — without needing a domain blocklist.
  const JOB_ID_RE = /href="([^"]*\/(?:jobs?|careers?|positions?|openings?|listings?|roles?|postings?|apply|talent|vacancies?)[^"]*\/\d{4,}[^"#]*)"/gi;
  const seen = new Set<string>();
  let match: RegExpExecArray | null;
  while ((match = JOB_ID_RE.exec(html)) !== null) {
    seen.add(match[1]);
  }
  return seen.size;
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let atsType: string, slug: string;
  try {
    const body = await request.json();
    atsType = body.atsType;
    slug = (body.slug ?? "").trim();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (!slug) return NextResponse.json({ error: "slug is required" }, { status: 400 });

  try {
    let jobCount: number;
    if (atsType === "greenhouse") jobCount = await testGreenhouse(slug);
    else if (atsType === "lever") jobCount = await testLever(slug);
    else if (atsType === "ashby") jobCount = await testAshby(slug);
    else if (atsType === "workday") jobCount = await testWorkday(slug);
    else if (atsType === "workable") jobCount = await testWorkable(slug);
    else if (atsType === "recruitee") jobCount = await testRecruitee(slug);
    else if (atsType === "phenom") jobCount = await testPhenom(slug);
    else if (atsType === "manual" || atsType === "homerun") jobCount = await testManual(slug);
    else if (atsType === "rippling") jobCount = await testManual(`https://ats.rippling.com/${slug}`);
    else return NextResponse.json({ error: `Cannot test ATS type: ${atsType}` }, { status: 400 });

    return NextResponse.json({ ok: true, jobCount });
  } catch (err) {
    const msg = String(err);
    if (msg.includes("BLOCKED")) {
      return NextResponse.json({ ok: false, blocked: true });
    }
    if (msg.includes("NOT_FOUND")) {
      return NextResponse.json({ ok: false, notFound: true });
    }
    return NextResponse.json({ ok: false, error: msg });
  }
}
