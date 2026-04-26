import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { findJobBoardUrl } from "@/lib/findJobBoardUrl";
import { detectAtsFromUrl } from "@/lib/detectAts";

export interface DiscoverResult {
  originalSlug: string;
  name: string;
  atsType: string;
  newSlug: string;
  verified: boolean;
  updated: number;
  error?: string;
}

// Verify an AI suggestion by hitting the real ATS API.
// Returns true if the board exists and has at least one job.
async function verifyAts(atsType: string, slug: string): Promise<boolean> {
  const timeout = AbortSignal.timeout(8_000);
  try {
    if (atsType === "greenhouse") {
      let res = await fetch(`https://boards.greenhouse.io/${slug}/jobs`, {
        headers: { "User-Agent": "JobTracker/1.0" },
        signal: timeout,
      });
      if (res.status === 404) {
        res = await fetch(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`, {
          headers: { "User-Agent": "JobTracker/1.0" },
          signal: AbortSignal.timeout(8_000),
        });
      }
      if (!res.ok) return false;
      const data = await res.json();
      return Array.isArray(data.jobs) && data.jobs.length > 0;
    }
    if (atsType === "lever") {
      const res = await fetch(`https://api.lever.co/v0/postings/${slug}?mode=json`, {
        headers: { "User-Agent": "JobTracker/1.0" },
        signal: timeout,
      });
      if (!res.ok) return false;
      const data = await res.json();
      return Array.isArray(data) && data.length > 0;
    }
    if (atsType === "ashby") {
      const res = await fetch("https://api.ashbyhq.com/posting-api/job-board", {
        method: "POST",
        headers: { "Content-Type": "application/json", "User-Agent": "JobTracker/1.0" },
        body: JSON.stringify({ organizationHostedJobsPageName: slug }),
        signal: timeout,
      });
      if (!res.ok) return false;
      const data = await res.json();
      return Array.isArray(data.results) && data.results.length > 0;
    }
    if (atsType === "workable") {
      const res = await fetch(`https://apply.workable.com/api/v1/widget/accounts/${slug}`, {
        headers: { "User-Agent": "JobTracker/1.0" },
        signal: timeout,
      });
      if (!res.ok) return false;
      const data = await res.json();
      return Array.isArray(data.jobs) && data.jobs.length > 0;
    }
    if (atsType === "recruitee") {
      const res = await fetch(`https://api.recruitee.com/c/${slug}/offers`, {
        headers: { "User-Agent": "JobTracker/1.0" },
        signal: timeout,
      });
      if (!res.ok) return false;
      const data = await res.json();
      return Array.isArray(data.offers) && data.offers.length > 0;
    }
    if (atsType === "smartrecruiters") {
      const res = await fetch(
        `https://api.smartrecruiters.com/v1/companies/${slug}/postings?limit=1`,
        { headers: { "User-Agent": "JobTracker/1.0" }, signal: timeout },
      );
      if (!res.ok) return false;
      const data = await res.json();
      return Array.isArray(data.content) && data.content.length > 0;
    }
    if (atsType === "bamboohr") {
      const res = await fetch(`https://${slug}.bamboohr.com/careers/list`, {
        headers: { "User-Agent": "JobTracker/1.0" }, signal: timeout,
      });
      if (!res.ok) return false;
      const data = await res.json();
      return Array.isArray(data.result) && data.result.length > 0;
    }
    if (atsType === "breezy") {
      const res = await fetch(`https://${slug}.breezy.hr/positions?state=published`, {
        headers: { "User-Agent": "JobTracker/1.0", Accept: "application/json" }, signal: timeout,
      });
      if (!res.ok) return false;
      const data = await res.json();
      return Array.isArray(data) && data.length > 0;
    }
    // homerun, rippling, workday, teamtailor: can't verify via fast public API
    return false;
  } catch {
    return false;
  }
}


export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.isAdmin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const companies = await prisma.company.findMany({
    where: { atsType: "manual" },
    select: { slug: true, name: true },
    distinct: ["slug"],
    orderBy: { createdAt: "asc" },
  });

  console.log(`[discover-ats] found ${companies.length} manual companies`);

  if (companies.length === 0) {
    return NextResponse.json({ results: [] });
  }

  const allResults: DiscoverResult[] = [];

  for (const { slug: originalSlug, name } of companies) {
    let atsType = "manual";
    let newSlug = originalSlug;
    let verified = false;
    let updated = 0;
    let error: string | undefined;

    try {
      const url = await findJobBoardUrl(name);
      if (url) {
        const detected = await detectAtsFromUrl(url);
        if ("atsType" in detected) {
          atsType = detected.atsType;
          newSlug = detected.slug;
          verified = await verifyAts(atsType, newSlug);
          console.log(`[discover-ats] ${name}: ${atsType}/${newSlug} — verified=${verified}`);

          if (verified) {
            const { count } = await prisma.company.updateMany({
              where: { slug: originalSlug, atsType: "manual" },
              data: { atsType, slug: newSlug, lastScrapeWarning: null },
            });
            updated = count;
          }
        }
      } else {
        console.log(`[discover-ats] ${name}: no URL found`);
      }
    } catch (err) {
      error = String(err);
      console.error(`[discover-ats] ${name}:`, err);
    }

    allResults.push({ originalSlug, name, atsType, newSlug, verified, updated, ...(error && { error }) });
  }

  return NextResponse.json({ results: allResults, batchErrors: [] });
}
