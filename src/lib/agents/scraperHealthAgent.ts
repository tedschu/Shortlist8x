/**
 * Unified scraper health agent — three-phase cascade.
 *
 * Runs on any manual company flagged by consecutiveZeroRuns >= 3 OR lastScrapeWarning set.
 *
 * Phase 1 — Re-detect (free):
 *   Runs detectAtsFromUrl on every flagged URL. If a known ATS is found and verified → update.
 *
 * Phase 2 — Gemini batch search (cheap):
 *   Sends remaining companies to Gemini 2.5 Flash with Google Search grounding.
 *   Each suggestion is verified before updating.
 *
 * Phase 3 — Claude agentic investigation (expensive):
 *   Only for companies where healthAgentCheckedAt IS NULL (never investigated).
 *   Claude uses web search + detect_ats tools, up to 8 turns per company, max 5 per run.
 *   healthAgentCheckedAt is stamped after each attempt to prevent re-runs.
 *
 * Run modes:
 *   "daily"   — Phases 1+2+3, scope: healthAgentCheckedAt IS NULL only
 *   "monthly" — Phases 1+2,   scope: all flagged companies
 *   "manual"  — Phases 1+2+3, scope: all flagged (Phase 3 only for never-checked)
 */

import Anthropic from "@anthropic-ai/sdk";
import { prisma } from "@/lib/prisma";
import { detectAtsFromUrl } from "@/lib/detectAts";
import { Prisma } from "@prisma/client";

export const ZERO_RUN_THRESHOLD = 3;
const MAX_PHASE3_PER_RUN = 5;
const GEMINI_BATCH_SIZE = 15;
const GROUNDED_MODEL = "gemini-2.5-flash";

export type AgentRunMode = "daily" | "monthly" | "manual";

interface FlaggedCompany {
  slug: string;
  name: string;
  atsType: string;
  consecutiveZeroRuns: number;
  userCount: number;
  healthAgentCheckedAt: Date | null;
}

interface AiSuggestion {
  originalIndex: number;
  atsType: string;
  newSlug: string;
}

export interface CompanyInvestigationResult {
  slug: string;
  name: string;
  atsType: string;
  consecutiveZeroRuns: number;
  userCount: number;
  phase: 1 | 2 | 3;
  action: "updated" | "no_change" | "empty_board" | "unknown";
  newAtsType?: string;
  newSlug?: string;
  usersAffected?: number;
  reasoning: string;
}

export interface HealthAgentReport {
  checkedAt: Date;
  mode: AgentRunMode;
  companies: CompanyInvestigationResult[];
  totalFixed: number;
  totalNeedsReview: number;
  phase1Fixed: number;
  phase2Fixed: number;
  phase3Fixed: number;
}

// ── Main entry point ──────────────────────────────────────────────────────────

export async function runScraperHealthAgent(mode: AgentRunMode = "manual"): Promise<HealthAgentReport> {
  const dailyOnly = mode === "daily";
  const flagged = await getFlaggedCompanies(dailyOnly);

  if (flagged.length === 0) {
    console.log("[health-agent] No flagged companies to process.");
    return { checkedAt: new Date(), mode, companies: [], totalFixed: 0, totalNeedsReview: 0, phase1Fixed: 0, phase2Fixed: 0, phase3Fixed: 0 };
  }

  console.log(`[health-agent] Mode: ${mode}. Processing ${flagged.length} flagged company(s).`);

  // Phase 1: Re-detect against existing scrapers
  const { fixed: p1Fixed, remaining: afterPhase1 } = await runPhase1(flagged);
  console.log(`[health-agent] Phase 1: ${p1Fixed.length} fixed, ${afterPhase1.length} remaining.`);

  // Phase 2: Gemini batch search
  const { fixed: p2Fixed, remaining: afterPhase2 } = afterPhase1.length > 0
    ? await runPhase2(afterPhase1)
    : { fixed: [] as CompanyInvestigationResult[], remaining: [] as FlaggedCompany[] };
  console.log(`[health-agent] Phase 2: ${p2Fixed.length} fixed, ${afterPhase2.length} remaining.`);

  // Phase 3: Claude agentic (daily + manual only, never-checked only)
  let p3Results: CompanyInvestigationResult[] = [];
  if (mode !== "monthly" && afterPhase2.length > 0) {
    const neverChecked = afterPhase2
      .filter((c) => c.healthAgentCheckedAt === null)
      .slice(0, MAX_PHASE3_PER_RUN);
    if (neverChecked.length > 0) {
      console.log(`[health-agent] Phase 3: investigating ${neverChecked.length} never-checked company(s).`);
      p3Results = await runPhase3(neverChecked);
    }
  }

  const allResults = [...p1Fixed, ...p2Fixed, ...p3Results];

  return {
    checkedAt: new Date(),
    mode,
    companies: allResults,
    totalFixed: allResults.filter((r) => r.action === "updated").length,
    totalNeedsReview: allResults.filter((r) => r.action === "no_change" || r.action === "unknown").length,
    phase1Fixed: p1Fixed.filter((r) => r.action === "updated").length,
    phase2Fixed: p2Fixed.filter((r) => r.action === "updated").length,
    phase3Fixed: p3Results.filter((r) => r.action === "updated").length,
  };
}

// ── Phase 1: Re-detect against existing scrapers ──────────────────────────────

async function runPhase1(companies: FlaggedCompany[]): Promise<{ fixed: CompanyInvestigationResult[]; remaining: FlaggedCompany[] }> {
  const fixed: CompanyInvestigationResult[] = [];
  const remaining: FlaggedCompany[] = [];

  for (const company of companies) {
    try {
      const detected = await detectAtsFromUrl(company.slug);
      if (
        "atsType" in detected &&
        detected.atsType !== "manual" &&
        (detected.atsType !== company.atsType || detected.slug !== company.slug)
      ) {
        const verified = await verifyAtsBoard(detected.atsType, detected.slug);
        if (verified) {
          const usersAffected = await updateCompanyInDb(company.slug, company.atsType, detected.atsType, detected.slug);
          fixed.push({
            ...company,
            phase: 1,
            action: "updated",
            newAtsType: detected.atsType,
            newSlug: detected.slug,
            usersAffected,
            reasoning: `Re-detect found company now uses ${detected.atsType}.`,
          });
          continue;
        }
      }
    } catch {
      // fall through to remaining
    }
    remaining.push(company);
  }

  return { fixed, remaining };
}

// ── Phase 2: Gemini batch search ──────────────────────────────────────────────

async function runPhase2(companies: FlaggedCompany[]): Promise<{ fixed: CompanyInvestigationResult[]; remaining: FlaggedCompany[] }> {
  const fixed: CompanyInvestigationResult[] = [];
  const fixedSlugs = new Set<string>();

  for (let i = 0; i < companies.length; i += GEMINI_BATCH_SIZE) {
    const batch = companies.slice(i, i + GEMINI_BATCH_SIZE);
    const batchNum = Math.floor(i / GEMINI_BATCH_SIZE) + 1;

    let suggestions: AiSuggestion[];
    try {
      suggestions = await geminiAskAi(batch.map((c) => ({ slug: c.slug, name: c.name })));
    } catch (err) {
      console.error(`[health-agent] Phase 2 batch ${batchNum} failed:`, err);
      continue;
    }

    await Promise.all(
      suggestions.map(async (s) => {
        const company = batch[s.originalIndex];
        if (!company) return;

        const verified = await verifyAtsBoard(s.atsType, s.newSlug);
        if (verified) {
          const usersAffected = await updateCompanyInDb(company.slug, company.atsType, s.atsType, s.newSlug);
          fixed.push({
            ...company,
            phase: 2,
            action: "updated",
            newAtsType: s.atsType,
            newSlug: s.newSlug,
            usersAffected,
            reasoning: `Gemini identified ${s.atsType} board and verification confirmed active jobs.`,
          });
          fixedSlugs.add(company.slug);
        }
      })
    );
  }

  const remaining = companies.filter((c) => !fixedSlugs.has(c.slug));
  return { fixed, remaining };
}

// ── Phase 3: Claude agentic investigation ─────────────────────────────────────

async function runPhase3(companies: FlaggedCompany[]): Promise<CompanyInvestigationResult[]> {
  const results: CompanyInvestigationResult[] = [];

  for (const company of companies) {
    try {
      const result = await investigateWithClaude(company);
      results.push({ ...result, phase: 3 });
    } catch (err) {
      console.error(`[health-agent] Phase 3 error for ${company.name}:`, err);
      results.push({ ...company, phase: 3, action: "unknown", reasoning: String(err) });
    }

    // Stamp regardless of outcome — prevents Phase 3 from re-running on this company
    await prisma.company.updateMany({
      where: { slug: company.slug, atsType: company.atsType },
      data: { healthAgentCheckedAt: new Date() },
    });

    // Pause between companies to stay under token rate limits
    await new Promise((r) => setTimeout(r, 8000));
  }

  return results;
}

// ── Gemini helper ─────────────────────────────────────────────────────────────

async function geminiAskAi(companies: { slug: string; name: string }[]): Promise<AiSuggestion[]> {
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

  if (!res.ok) throw new Error(`Gemini API error ${res.status}: ${await res.text()}`);

  const data = await res.json();
  const parts: Array<{ text?: string }> = data.candidates?.[0]?.content?.parts ?? [];
  const raw = parts.find((p) => p.text)?.text ?? "[]";
  const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/i, "").trim();

  try {
    const parsed = JSON.parse(cleaned);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r): r is AiSuggestion =>
        typeof r.originalIndex === "number" &&
        typeof r.atsType === "string" &&
        typeof r.newSlug === "string"
    );
  } catch {
    return [];
  }
}

// ── ATS board verification ────────────────────────────────────────────────────

async function verifyAtsBoard(atsType: string, slug: string): Promise<boolean> {
  const timeout = AbortSignal.timeout(8_000);
  try {
    if (atsType === "greenhouse") {
      let res = await fetch(`https://boards.greenhouse.io/${slug}/jobs`, {
        headers: { "User-Agent": "JobTracker/1.0" }, signal: timeout,
      });
      if (res.status === 404) {
        res = await fetch(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`, {
          headers: { "User-Agent": "JobTracker/1.0" }, signal: AbortSignal.timeout(8_000),
        });
      }
      if (!res.ok) return false;
      const data = await res.json();
      return Array.isArray(data.jobs) && data.jobs.length > 0;
    }
    if (atsType === "lever") {
      const res = await fetch(`https://api.lever.co/v0/postings/${slug}?mode=json`, {
        headers: { "User-Agent": "JobTracker/1.0" }, signal: timeout,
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
        headers: { "User-Agent": "JobTracker/1.0" }, signal: timeout,
      });
      if (!res.ok) return false;
      const data = await res.json();
      return Array.isArray(data.jobs) && data.jobs.length > 0;
    }
    if (atsType === "recruitee") {
      const res = await fetch(`https://api.recruitee.com/c/${slug}/offers`, {
        headers: { "User-Agent": "JobTracker/1.0" }, signal: timeout,
      });
      if (!res.ok) return false;
      const data = await res.json();
      return Array.isArray(data.offers) && data.offers.length > 0;
    }
    if (atsType === "smartrecruiters") {
      const res = await fetch(
        `https://api.smartrecruiters.com/v1/companies/${slug}/postings?limit=1`,
        { headers: { "User-Agent": "JobTracker/1.0" }, signal: timeout }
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
    // homerun, rippling, workday, teamtailor, phenom, icims: no fast public API — allow through
    return true;
  } catch {
    return false;
  }
}

// ── Claude agentic investigation ──────────────────────────────────────────────

async function investigateWithClaude(company: FlaggedCompany): Promise<Omit<CompanyInvestigationResult, "phase">> {
  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const tools: Anthropic.Tool[] = [
    {
      name: "detect_ats",
      description: "Run our ATS detection pipeline against a URL. Returns the detected ATS type and slug, or 'manual' if no supported ATS is found.",
      input_schema: {
        type: "object" as const,
        properties: { url: { type: "string", description: "The careers page URL to check" } },
        required: ["url"],
      },
    },
    {
      name: "update_company_ats",
      description: "Commit your finding to the database. Always call this once you have enough information — even if you couldn't find anything.",
      input_schema: {
        type: "object" as const,
        properties: {
          action: {
            type: "string",
            enum: ["updated", "no_change", "empty_board", "unknown"],
            description: "updated = found a working ATS URL; no_change = same ATS, may need manual fix; empty_board = no active jobs board; unknown = couldn't determine",
          },
          new_careers_url: { type: "string", description: "Required when action=updated. The new working careers page URL." },
          reasoning: { type: "string", description: "1-2 sentences explaining what you found." },
        },
        required: ["action", "reasoning"],
      },
    },
  ];

  const messages: Anthropic.MessageParam[] = [
    {
      role: "user",
      content: `You are diagnosing a broken job scraper for "${company.name}".

Current configuration:
- ATS type: ${company.atsType}
- Slug/URL: ${company.slug}
- Consecutive pipeline runs returning 0 jobs: ${company.consecutiveZeroRuns}
- Users affected: ${company.userCount}

Your task:
1. First try detect_ats on the current slug/URL to see if it still resolves correctly.
2. If that fails or returns manual, use web_search to find the company's current careers/jobs page.
3. If you find a new URL, try detect_ats on it to confirm the ATS.
4. Call update_company_ats with your finding.

Supported ATS types: greenhouse, lever, ashby, workday, workable, recruitee, homerun, rippling, phenom, teamtailor, smartrecruiters, bamboohr, breezy, icims, manual.`,
    },
  ];

  let finalResult: Omit<CompanyInvestigationResult, "phase"> = {
    ...company,
    action: "unknown",
    reasoning: "Agent loop did not complete.",
  };

  for (let turn = 0; turn < 8; turn++) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const response = await (anthropic.messages.create as any)(
      {
        model: "claude-haiku-4-5-20251001",
        max_tokens: 1024,
        tools: [{ type: "web_search_20250305", name: "web_search" }, ...tools],
        messages,
      },
      { headers: { "anthropic-beta": "web-search-2025-03-05" } }
    );

    messages.push({ role: "assistant", content: response.content });
    if (response.stop_reason === "end_turn") break;

    if (response.stop_reason === "tool_use") {
      const toolResults: Anthropic.ToolResultBlockParam[] = [];
      let done = false;

      for (const block of response.content) {
        if (block.type !== "tool_use") continue;

        if (block.name === "web_search") {
          toolResults.push({ type: "tool_result", tool_use_id: block.id, content: "Search executed by Anthropic." });
        } else if (block.name === "detect_ats") {
          const { url } = block.input as { url: string };
          let content: string;
          try {
            const detected = await detectAtsFromUrl(url);
            content = JSON.stringify(detected);
          } catch (err) {
            content = JSON.stringify({ error: String(err) });
          }
          toolResults.push({ type: "tool_result", tool_use_id: block.id, content });
        } else if (block.name === "update_company_ats") {
          const input = block.input as { action: string; new_careers_url?: string; reasoning: string };
          let usersAffected = 0;
          let resolvedAtsType: string | undefined;
          let resolvedSlug: string | undefined;
          let toolResultContent = "Recorded.";

          if (input.action === "updated" && input.new_careers_url) {
            try {
              const detected = await detectAtsFromUrl(input.new_careers_url);
              if ("atsType" in detected && detected.atsType !== "manual") {
                const boardLive = await verifyAtsBoard(detected.atsType, detected.slug);
                if (!boardLive) {
                  toolResultContent = `Board API returned an error for ${detected.atsType}/${detected.slug} — not updating.`;
                  finalResult = { ...company, action: "no_change", reasoning: `${input.reasoning} (board verification failed)` };
                } else {
                  resolvedAtsType = detected.atsType;
                  resolvedSlug = detected.slug;
                  usersAffected = await updateCompanyInDb(company.slug, company.atsType, detected.atsType, detected.slug);
                  toolResultContent = `Updated ${usersAffected} record(s) to ${detected.atsType}.`;
                  finalResult = { ...company, action: "updated", newAtsType: resolvedAtsType, newSlug: resolvedSlug, usersAffected, reasoning: input.reasoning };
                }
              } else {
                toolResultContent = "URL found but no supported ATS detected — no update made.";
                finalResult = { ...company, action: "no_change", reasoning: `${input.reasoning} (ATS not identifiable)` };
              }
            } catch (err) {
              toolResultContent = `Detection error: ${String(err)}`;
              finalResult = { ...company, action: "unknown", reasoning: input.reasoning };
            }
          } else {
            finalResult = { ...company, action: input.action as CompanyInvestigationResult["action"], reasoning: input.reasoning };
          }

          toolResults.push({ type: "tool_result", tool_use_id: block.id, content: toolResultContent });
          done = true;
        }
      }

      if (toolResults.length > 0) messages.push({ role: "user", content: toolResults });
      if (done) break;
    }
  }

  return finalResult;
}

// ── DB helper ─────────────────────────────────────────────────────────────────

async function getFlaggedCompanies(dailyOnly: boolean): Promise<FlaggedCompany[]> {
  const rows = await prisma.$queryRaw<
    Array<{
      slug: string;
      name: string;
      atsType: string;
      consecutiveZeroRuns: number;
      userCount: bigint;
      healthAgentCheckedAt: Date | null;
    }>
  >(Prisma.sql`
    SELECT slug, MAX(name) AS name, "atsType",
           MAX("consecutiveZeroRuns") AS "consecutiveZeroRuns",
           COUNT(DISTINCT "userId") AS "userCount",
           MAX("healthAgentCheckedAt") AS "healthAgentCheckedAt"
    FROM "Company"
    WHERE "isActive" = true
      AND "atsType" = 'manual'
      AND ("consecutiveZeroRuns" >= ${ZERO_RUN_THRESHOLD} OR "lastScrapeWarning" IS NOT NULL)
      ${dailyOnly ? Prisma.sql`AND "healthAgentCheckedAt" IS NULL` : Prisma.sql``}
    GROUP BY slug, "atsType"
    ORDER BY MAX("consecutiveZeroRuns") DESC
  `);

  return rows.map((r) => ({
    slug: r.slug,
    name: r.name,
    atsType: r.atsType,
    consecutiveZeroRuns: Number(r.consecutiveZeroRuns),
    userCount: Number(r.userCount),
    healthAgentCheckedAt: r.healthAgentCheckedAt,
  }));
}

async function updateCompanyInDb(oldSlug: string, oldAtsType: string, newAtsType: string, newSlug: string): Promise<number> {
  const result = await prisma.company.updateMany({
    where: { slug: oldSlug, atsType: oldAtsType },
    data: { atsType: newAtsType, slug: newSlug, consecutiveZeroRuns: 0, lastScrapeWarning: null, healthAgentCheckedAt: null },
  });
  console.log(`[health-agent] DB updated: ${oldAtsType}/${oldSlug} → ${newAtsType}/${newSlug} (${result.count} rows)`);
  return result.count;
}
