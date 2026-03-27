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
  // slug may be "boardSlug?offices[]=ID&departments[]=ID" — handle filtered slugs
  const qIdx = slug.indexOf("?");
  const boardSlug = qIdx !== -1 ? slug.slice(0, qIdx) : slug;

  if (qIdx !== -1) {
    const params = new URLSearchParams(slug.slice(qIdx + 1));
    const officeIds = params.getAll("offices[]").map(Number).filter(Boolean);
    const departmentIds = params.getAll("departments[]").map(Number).filter(Boolean);
    if (officeIds.length > 0 || departmentIds.length > 0) {
      const apiBase = `https://boards-api.greenhouse.io/v1/boards/${boardSlug}`;
      const signal = AbortSignal.timeout(10_000);
      const jobIds = new Set<number>();
      if (officeIds.length > 0) {
        const r = await fetch(`${apiBase}/offices`, { headers: { "User-Agent": "JobTracker/1.0" }, signal });
        if (r.ok) {
          const d: { offices: Array<{ id: number; departments: Array<{ jobs?: Array<{ id: number }> }> }> } = await r.json();
          for (const office of d.offices) {
            if (officeIds.includes(office.id)) {
              for (const dept of office.departments) {
                for (const job of dept.jobs ?? []) jobIds.add(job.id);
              }
            }
          }
        }
      }
      if (departmentIds.length > 0) {
        const r = await fetch(`${apiBase}/departments`, { headers: { "User-Agent": "JobTracker/1.0" }, signal });
        if (r.ok) {
          const d: { departments: Array<{ id: number; jobs?: Array<{ id: number }> }> } = await r.json();
          for (const dept of d.departments) {
            if (departmentIds.includes(dept.id)) {
              for (const job of dept.jobs ?? []) jobIds.add(job.id);
            }
          }
        }
      }
      if (jobIds.size > 0) return jobIds.size;
      // Fall through to unfiltered count if filter returned nothing (invalid IDs etc.)
    }
  }

  // Unfiltered: try legacy board host first (no content=true to keep it fast)
  let res = await fetch(`https://boards.greenhouse.io/${boardSlug}/jobs`, {
    headers: { "User-Agent": "JobTracker/1.0" },
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 404) {
    res = await fetch(`https://boards-api.greenhouse.io/v1/boards/${boardSlug}/jobs`, {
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
  const { tenant, wdHost, sitePath } = parsed;
  const res = await fetch(`https://${wdHost}/wday/cxs/${tenant}/${sitePath}/jobs`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify({ appliedFacets: {}, limit: 1, offset: 0, searchText: "" }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throwForStatus(res.status);
  const data = await res.json();
  return typeof data.total === "number" ? data.total : 0;
}

async function testSmartRecruiters(slug: string): Promise<number> {
  const res = await fetch(
    `https://api.smartrecruiters.com/v1/companies/${slug}/postings?limit=100`,
    {
      headers: { "User-Agent": "JobTracker/1.0" },
      signal: AbortSignal.timeout(10_000),
    },
  );
  if (!res.ok) throwForStatus(res.status);
  const data = await res.json();
  return Array.isArray(data.content) ? data.content.length : 0;
}

async function testBambooHR(slug: string): Promise<number> {
  const res = await fetch(`https://${slug}.bamboohr.com/careers/list`, {
    headers: { "User-Agent": "JobTracker/1.0" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throwForStatus(res.status);
  const data = await res.json();
  return Array.isArray(data.result) ? data.result.length : 0;
}

async function testIcims(slug: string): Promise<number> {
  const tenant = slug.replace(/\.icims\.com$/, "");
  const res = await fetch(
    `https://${tenant}.icims.com/jobs/search?ics=json&iis=Indeed&field_jsch_status=Active&numresults=100`,
    {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; JobTracker/1.0)" },
      signal: AbortSignal.timeout(10_000),
    },
  );
  if (!res.ok) throwForStatus(res.status);
  const data = await res.json();
  return Array.isArray(data.searchResults) ? data.searchResults.length : 0;
}

async function testBreezy(slug: string): Promise<number> {
  const res = await fetch(`https://${slug}.breezy.hr/positions?state=published`, {
    headers: { "User-Agent": "JobTracker/1.0", Accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throwForStatus(res.status);
  const data = await res.json();
  return Array.isArray(data) ? data.length : 0;
}

async function testTeamtailor(slug: string): Promise<number> {
  const res = await fetch(`https://${slug}.teamtailor.com/jobs`, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; JobTracker/1.0)" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throwForStatus(res.status);
  const html = await res.text();
  const matches = html.match(/href="\/(?:[a-z]{2}\/)?jobs\/(\d+)-[a-zA-Z0-9-]+"/g);
  const unique = new Set(matches ?? []);
  return unique.size;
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

interface AtsSuggestion {
  atsType: string;
  url: string;
}

// URL-based patterns extract the exact org slug
const ATS_URL_PATTERNS: { pattern: RegExp; atsType: string; buildUrl: (m: RegExpMatchArray) => string }[] = [
  {
    pattern: /https?:\/\/jobs\.ashbyhq\.com\/([a-zA-Z0-9_-]+)/i,
    atsType: "ashby",
    buildUrl: (m) => `https://jobs.ashbyhq.com/${m[1]}`,
  },
  {
    // Ashby embed script: jobs.ashbyhq.com/api/non-user-facing/job-board/{slug}/
    pattern: /ashbyhq\.com\/(?:[^/\s"']*\/)*([a-zA-Z0-9_-]{2,})(?:\/|"|')/i,
    atsType: "ashby",
    buildUrl: (m) => `https://jobs.ashbyhq.com/${m[1]}`,
  },
  {
    pattern: /https?:\/\/boards\.greenhouse\.io\/([a-zA-Z0-9_-]+)/i,
    atsType: "greenhouse",
    buildUrl: (m) => `https://boards.greenhouse.io/${m[1]}`,
  },
  {
    pattern: /https?:\/\/jobs\.lever\.co\/([a-zA-Z0-9_-]+)/i,
    atsType: "lever",
    buildUrl: (m) => `https://jobs.lever.co/${m[1]}`,
  },
  {
    pattern: /https?:\/\/apply\.workable\.com\/([a-zA-Z0-9_-]+)/i,
    atsType: "workable",
    buildUrl: (m) => `https://apply.workable.com/${m[1]}`,
  },
  {
    pattern: /https?:\/\/([a-zA-Z0-9_-]+)\.recruitee\.com/i,
    atsType: "recruitee",
    buildUrl: (m) => `https://${m[1]}.recruitee.com`,
  },
  {
    pattern: /https?:\/\/([a-zA-Z0-9_-]+)\.teamtailor\.com/i,
    atsType: "teamtailor",
    buildUrl: (m) => `https://${m[1]}.teamtailor.com/jobs`,
  },
  {
    pattern: /https?:\/\/(?:careers|jobs)\.smartrecruiters\.com\/([a-zA-Z0-9_-]+)/i,
    atsType: "smartrecruiters",
    buildUrl: (m) => `https://careers.smartrecruiters.com/${m[1]}`,
  },
  {
    pattern: /https?:\/\/([a-zA-Z0-9_-]+)\.bamboohr\.com/i,
    atsType: "bamboohr",
    buildUrl: (m) => `https://${m[1]}.bamboohr.com/careers`,
  },
  {
    pattern: /https?:\/\/([a-zA-Z0-9_-]+)\.breezy\.hr/i,
    atsType: "breezy",
    buildUrl: (m) => `https://${m[1]}.breezy.hr`,
  },
];

// Keyword fallbacks: when the ATS name appears in text but we can't extract a slug
const ATS_KEYWORD_PATTERNS: { pattern: RegExp; atsType: string; fallbackUrl: string }[] = [
  { pattern: /\bashby\b|\bashbyhq\b/i, atsType: "ashby", fallbackUrl: "https://jobs.ashbyhq.com" },
  { pattern: /\bgreenhouse\b/i, atsType: "greenhouse", fallbackUrl: "https://boards.greenhouse.io" },
  { pattern: /\blever\.co\b|\bpowered by lever\b/i, atsType: "lever", fallbackUrl: "https://jobs.lever.co" },
  { pattern: /\bworkable\b/i, atsType: "workable", fallbackUrl: "https://apply.workable.com" },
  { pattern: /\brecruitee\b/i, atsType: "recruitee", fallbackUrl: "https://recruitee.com" },
  { pattern: /\bteamtailor\b/i, atsType: "teamtailor", fallbackUrl: "https://teamtailor.com" },
  { pattern: /\bsmartrecruiters\b/i, atsType: "smartrecruiters", fallbackUrl: "https://careers.smartrecruiters.com" },
  { pattern: /\bbamboohr\b/i, atsType: "bamboohr", fallbackUrl: "https://bamboohr.com" },
  { pattern: /\bbreezy\b|\bbreezy\.hr\b/i, atsType: "breezy", fallbackUrl: "https://breezy.hr" },
];

function detectAtsSuggestion(html: string): AtsSuggestion | undefined {
  for (const { pattern, atsType, buildUrl } of ATS_URL_PATTERNS) {
    const m = html.match(pattern);
    if (m) return { atsType, url: buildUrl(m) };
  }
  for (const { pattern, atsType, fallbackUrl } of ATS_KEYWORD_PATTERNS) {
    if (pattern.test(html)) return { atsType, url: fallbackUrl };
  }
  return undefined;
}

async function testManual(slug: string): Promise<{ count: number; blocked?: boolean; notFound?: boolean; suggestion?: AtsSuggestion }> {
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
    // Try to scan body for ATS hints even on blocked responses
    let suggestion: AtsSuggestion | undefined;
    try {
      const html = await res.text();
      suggestion = detectAtsSuggestion(html);
    } catch { /* ignore */ }
    return { count: 0, blocked: true, suggestion };
  }
  if (res.status === 404) {
    return { count: 0, notFound: true };
  }
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  const html = await res.text();

  // JSON-LD JobPosting structured data
  const jsonLdMatches = html.match(/"@type"\s*:\s*"JobPosting"/gi) ?? [];
  if (jsonLdMatches.length > 0) return { count: jsonLdMatches.length };

  // Count job links by requiring a job-related keyword in the path before a numeric ID.
  // This filters out false positives like press article links (e.g. fastcompany.com/90719976/...)
  // and asset URLs with year-based paths — without needing a domain blocklist.
  const JOB_ID_RE = /href="([^"]*\/(?:jobs?|careers?|positions?|openings?|listings?|roles?|postings?|apply|talent|vacancies?)[^"]*\/\d{4,}[^"#]*)"/gi;
  const seen = new Set<string>();
  let match: RegExpExecArray | null;
  while ((match = JOB_ID_RE.exec(html)) !== null) {
    seen.add(match[1]);
  }

  const count = seen.size;
  if (count === 0) {
    return { count: 0, suggestion: detectAtsSuggestion(html) };
  }
  return { count };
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
    let suggestion: AtsSuggestion | undefined;
    if (atsType === "greenhouse") jobCount = await testGreenhouse(slug);
    else if (atsType === "lever") jobCount = await testLever(slug);
    else if (atsType === "ashby") jobCount = await testAshby(slug);
    else if (atsType === "workday") jobCount = await testWorkday(slug);
    else if (atsType === "workable") jobCount = await testWorkable(slug);
    else if (atsType === "recruitee") jobCount = await testRecruitee(slug);
    else if (atsType === "teamtailor") jobCount = await testTeamtailor(slug);
    else if (atsType === "smartrecruiters") jobCount = await testSmartRecruiters(slug);
    else if (atsType === "bamboohr") jobCount = await testBambooHR(slug);
    else if (atsType === "breezy") jobCount = await testBreezy(slug);
    else if (atsType === "icims") jobCount = await testIcims(slug);
    else if (atsType === "phenom") jobCount = await testPhenom(slug);
    else if (atsType === "manual" || atsType === "homerun") {
      const result = await testManual(slug);
      if (result.blocked) return NextResponse.json({ ok: false, blocked: true, ...(result.suggestion && { suggestion: result.suggestion }) });
      if (result.notFound) return NextResponse.json({ ok: false, notFound: true });
      jobCount = result.count;
      suggestion = result.suggestion;
    } else if (atsType === "rippling") {
      const result = await testManual(`https://ats.rippling.com/${slug}`);
      if (result.blocked) return NextResponse.json({ ok: false, blocked: true, ...(result.suggestion && { suggestion: result.suggestion }) });
      if (result.notFound) return NextResponse.json({ ok: false, notFound: true });
      jobCount = result.count;
      suggestion = result.suggestion;
    } else return NextResponse.json({ error: `Cannot test ATS type: ${atsType}` }, { status: 400 });

    return NextResponse.json({ ok: true, jobCount, ...(suggestion && { suggestion }) });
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
