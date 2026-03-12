import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
// Uses the native Gemini REST API (not the OpenAI compat shim) so we can
// enable Google Search grounding, which gives significantly better results
// than relying on stale training-data knowledge.
const GROUNDED_MODEL = "gemini-2.5-flash";

interface AiSuggestion {
  originalIndex: number;
  atsType: string;
  newSlug: string;
}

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

async function askAi(
  companies: { slug: string; name: string }[]
): Promise<AiSuggestion[]> {
  const companyList = companies
    .map((c, i) => `${i}: ${c.name} (careers URL: ${c.slug})`)
    .join("\n");

  const prompt = `You are helping identify which ATS (Applicant Tracking System) each company uses for job postings. Use Google Search to look up their current careers/jobs page and identify the ATS.

For each company below, search for their ATS and return an entry. Skip any company you cannot find reliable information for.

Supported ATS types and what to use as newSlug:
- greenhouse: board slug (e.g. "gongio" from boards.greenhouse.io/gongio)
- lever: slug (e.g. "acme" from jobs.lever.co/acme)
- ashby: org slug (e.g. "acme" from jobs.ashbyhq.com/acme)
- workable: account slug (e.g. "acme" from apply.workable.com/acme)
- recruitee: company slug (e.g. "acme" from acme.recruitee.com)
- rippling: slug (e.g. "acme" from ats.rippling.com/acme)
- homerun: subdomain slug (e.g. "ghost" from ghost.homerun.co)
- teamtailor: company slug (e.g. "acme" from acme.teamtailor.com)
- smartrecruiters: company slug (e.g. "acme" from careers.smartrecruiters.com/acme)
- bamboohr: subdomain slug (e.g. "acme" from acme.bamboohr.com)
- breezy: subdomain slug (e.g. "acme" from acme.breezy.hr)

Companies to identify (use the number before each company as originalIndex):
${companyList}

Return ONLY valid JSON — no prose, no markdown, no code fences.
Format: [{"originalIndex": 0, "atsType": "greenhouse", "newSlug": "gongio"}]
Return [] if none are recognizable.`;

  const apiKey = process.env.GEMINI_API_KEY ?? "";
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GROUNDED_MODEL}:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }], role: "user" }],
        tools: [{ google_search: {} }],
      }),
      signal: AbortSignal.timeout(60_000),
    }
  );

  if (!res.ok) {
    throw new Error(`Gemini API error ${res.status}: ${await res.text()}`);
  }

  const data = await res.json();
  // Grounded responses have multiple parts; find the text part
  const parts: Array<{ text?: string }> = data.candidates?.[0]?.content?.parts ?? [];
  const raw = parts.find((p) => p.text)?.text ?? "[]";
  console.log("[discover-ats] raw AI response:", raw);

  const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/i, "").trim();

  try {
    const parsed = JSON.parse(cleaned);
    if (!Array.isArray(parsed)) {
      console.log("[discover-ats] AI response is not an array:", typeof parsed);
      return [];
    }
    const valid = parsed.filter(
      (r): r is AiSuggestion =>
        typeof r.originalIndex === "number" &&
        typeof r.atsType === "string" &&
        typeof r.newSlug === "string"
    );
    console.log("[discover-ats] parsed suggestions:", JSON.stringify(valid));
    return valid;
  } catch (e) {
    console.error("[discover-ats] JSON parse failed:", e, "raw:", cleaned);
    return [];
  }
}

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.isAdmin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Distinct manual slugs with a representative name
  const companies = await prisma.company.findMany({
    where: { atsType: "manual" },
    select: { slug: true, name: true },
    distinct: ["slug"],
    orderBy: { createdAt: "asc" },
  });

  console.log(`[discover-ats] found ${companies.length} manual companies:`, companies.map((c) => `${c.name} (${c.slug})`));

  if (companies.length === 0) {
    return NextResponse.json({ results: [] });
  }

  const BATCH = 15;
  const allResults: DiscoverResult[] = [];
  const batchErrors: string[] = [];

  for (let i = 0; i < companies.length; i += BATCH) {
    const batch = companies.slice(i, i + BATCH);
    const batchNum = Math.floor(i / BATCH) + 1;
    console.log(`[discover-ats] sending batch ${batchNum}:`, batch.map((c) => c.name));
    let suggestions: AiSuggestion[];
    try {
      suggestions = await askAi(batch);
    } catch (err) {
      const msg = `Batch ${batchNum} (companies ${i + 1}–${Math.min(i + BATCH, companies.length)}): AI call failed — ${String(err)}`;
      console.error("[discover-ats]", msg);
      batchErrors.push(msg);
      continue;
    }

    // Verify and update each suggestion in parallel
    await Promise.all(
      suggestions.map(async (s) => {
        const company = batch[s.originalIndex];
        if (!company) {
          console.warn(`[discover-ats] originalIndex ${s.originalIndex} out of range for batch of ${batch.length}`);
          return;
        }
        const { slug: originalSlug, name } = company;

        const verified = await verifyAts(s.atsType, s.newSlug);
        console.log(`[discover-ats] ${name}: AI suggested ${s.atsType}/${s.newSlug} — verified=${verified}`);

        let updated = 0;
        let error: string | undefined;

        if (verified) {
          try {
            const { count } = await prisma.company.updateMany({
              where: { slug: originalSlug, atsType: "manual" },
              data: { atsType: s.atsType, slug: s.newSlug, lastScrapeWarning: null },
            });
            updated = count;
          } catch (err) {
            error = String(err);
          }
        }

        allResults.push({
          originalSlug,
          name,
          atsType: s.atsType,
          newSlug: s.newSlug,
          verified,
          updated,
          ...(error && { error }),
        });
      })
    );
  }

  return NextResponse.json({ results: allResults, batchErrors });
}
