import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { parseWorkdayUrl } from "@/lib/scrapers/workday";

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
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return Array.isArray(data.jobs) ? data.jobs.length : 0;
}

async function testLever(slug: string): Promise<number> {
  const res = await fetch(`https://api.lever.co/v0/postings/${slug}?mode=json`, {
    headers: { "User-Agent": "JobTracker/1.0" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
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
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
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
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return Array.isArray(data.jobs) ? data.jobs.length : 0;
}

async function testRecruitee(slug: string): Promise<number> {
  const res = await fetch(`https://api.recruitee.com/c/${slug}/offers`, {
    headers: { "User-Agent": "JobTracker/1.0" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return Array.isArray(data.offers) ? data.offers.length : 0;
}

async function testWorkday(slug: string): Promise<number> {
  const parsed = parseWorkdayUrl(slug);
  if (!parsed) throw new Error("Invalid Workday URL");
  const { tenant, wdHost, sitePath } = parsed;
  const res = await fetch(`https://${wdHost}/wday/cxs/${tenant}/${sitePath}/jobs`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify({ appliedFacets: {}, limit: 1, offset: 0, searchText: "" }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return typeof data.total === "number" ? data.total : 0;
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
    else return NextResponse.json({ error: "Cannot test manual entries" }, { status: 400 });

    return NextResponse.json({ ok: true, jobCount });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String(err) });
  }
}
