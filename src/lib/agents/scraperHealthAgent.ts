/**
 * Agentic scraper health monitor.
 *
 * For each company that has returned 0 jobs for ZERO_RUN_THRESHOLD consecutive
 * pipeline runs, Claude investigates using two tools:
 *   1. detectAts  — calls our existing detectAtsFromUrl() as a fast-path check
 *   2. web_search — Anthropic-hosted search as a fallback when the slug itself is stale
 *   3. update_company_ats — structured output + DB commit when Claude is confident
 *
 * The agent loop runs per-company (max 8 turns). After all companies are checked,
 * a HealthAgentReport is returned for use in the daily email.
 */

import Anthropic from "@anthropic-ai/sdk";
import { prisma } from "@/lib/prisma";
import { detectAtsFromUrl } from "@/lib/detectAts";
import { Prisma } from "@prisma/client";

export const ZERO_RUN_THRESHOLD = 3;

// Max companies to investigate per run. Web search results are large (~4–8K
// tokens each), so processing too many at once hits the 50K tokens/min limit.
const MAX_PER_RUN = 5;

export interface CompanyInvestigationResult {
  slug: string;
  name: string;
  atsType: string;
  consecutiveZeroRuns: number;
  userCount: number;
  action: "updated" | "no_change" | "empty_board" | "unknown";
  newAtsType?: string;
  newSlug?: string;
  usersAffected?: number;
  reasoning: string;
}

export interface HealthAgentReport {
  checkedAt: Date;
  companies: CompanyInvestigationResult[];
  totalFixed: number;
  totalNeedsReview: number;
}

// ── Main entry point ─────────────────────────────────────────────────────────

export async function runScraperHealthAgent(): Promise<HealthAgentReport> {
  // Only investigate companies that:
  //   a) have never been checked by the agent, OR
  //   b) were last checked >30 days ago (enough time for a company to actually migrate)
  // This prevents re-investigating the same unresolvable slug every day.
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const flagged = await prisma.$queryRaw<
    Array<{
      slug: string;
      name: string;
      atsType: string;
      consecutiveZeroRuns: number;
      userCount: bigint;
    }>
  >(Prisma.sql`
    SELECT slug, MAX(name) AS name, "atsType",
           MAX("consecutiveZeroRuns") AS "consecutiveZeroRuns",
           COUNT(DISTINCT "userId") AS "userCount"
    FROM "Company"
    WHERE "consecutiveZeroRuns" >= ${ZERO_RUN_THRESHOLD}
      AND "isActive" = true
      AND "atsType" = 'manual'
      AND ("healthAgentCheckedAt" IS NULL OR "healthAgentCheckedAt" < ${thirtyDaysAgo})
    GROUP BY slug, "atsType"
    ORDER BY MAX("consecutiveZeroRuns") DESC
    LIMIT ${MAX_PER_RUN}
  `);

  if (flagged.length === 0) {
    console.log("[health-agent] All scrapers healthy — no flagged companies.");
    return { checkedAt: new Date(), companies: [], totalFixed: 0, totalNeedsReview: 0 };
  }

  console.log(`[health-agent] Investigating ${flagged.length} flagged company(s)…`);

  const results: CompanyInvestigationResult[] = [];

  for (const row of flagged) {
    const company = {
      slug: row.slug,
      name: row.name,
      atsType: row.atsType,
      consecutiveZeroRuns: row.consecutiveZeroRuns,
      userCount: Number(row.userCount),
    };
    console.log(`[health-agent] → ${company.name} (${company.atsType}, ${company.consecutiveZeroRuns} zero runs)`);

    try {
      const result = await investigateCompany(company);
      results.push(result);
      console.log(`[health-agent]   action=${result.action} ${result.newAtsType ? `→ ${result.newAtsType}` : ""}`);

      // If the agent couldn't fix it, stamp healthAgentCheckedAt so it's skipped
      // for the next 7 days. Companies that were auto-fixed already had
      // consecutiveZeroRuns reset to 0 (and drop out of the query naturally).
      if (result.action !== "updated") {
        await prisma.company.updateMany({
          where: { slug: company.slug, atsType: company.atsType },
          data: { healthAgentCheckedAt: new Date() },
        });
      }
    } catch (err) {
      console.error(`[health-agent]   Error investigating ${company.name}:`, err);
      results.push({ ...company, action: "unknown", reasoning: String(err) });
      await prisma.company.updateMany({
        where: { slug: company.slug, atsType: company.atsType },
        data: { healthAgentCheckedAt: new Date() },
      });
    }

    // Pause between companies — web search results are large, so we need
    // enough headroom to stay under the 50K input tokens/min rate limit.
    await new Promise((r) => setTimeout(r, 8000));
  }

  return {
    checkedAt: new Date(),
    companies: results,
    totalFixed: results.filter((r) => r.action === "updated").length,
    totalNeedsReview: results.filter((r) => r.action === "no_change" || r.action === "unknown").length,
  };
}

// ── Per-company investigation ─────────────────────────────────────────────────

async function investigateCompany(company: {
  slug: string;
  name: string;
  atsType: string;
  consecutiveZeroRuns: number;
  userCount: number;
}): Promise<CompanyInvestigationResult> {
  // Fast path: if the slug itself looks like a URL, try detectAtsFromUrl directly
  // before spinning up Claude. Saves API cost for simple cases (e.g. slug changed).
  const looksLikeUrl = company.slug.startsWith("http") || company.slug.includes(".");
  if (looksLikeUrl) {
    try {
      const detected = await detectAtsFromUrl(company.slug);
      if (
        "atsType" in detected &&
        detected.atsType !== "manual" &&
        (detected.atsType !== company.atsType || detected.slug !== company.slug)
      ) {
        const usersAffected = await updateCompanyInDb(
          company.slug,
          company.atsType,
          detected.atsType,
          detected.slug,
        );
        return {
          ...company,
          action: "updated",
          newAtsType: detected.atsType,
          newSlug: detected.slug,
          usersAffected,
          reasoning: `URL re-check found company now uses ${detected.atsType} (no AI needed).`,
        };
      }
    } catch {
      // fall through to Claude
    }
  }

  // Claude investigation with web search fallback
  return runClaudeInvestigation(company);
}

// ── Claude agentic loop ───────────────────────────────────────────────────────

async function runClaudeInvestigation(company: {
  slug: string;
  name: string;
  atsType: string;
  consecutiveZeroRuns: number;
  userCount: number;
}): Promise<CompanyInvestigationResult> {
  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const tools: Anthropic.Tool[] = [
    {
      name: "detect_ats",
      description:
        "Run our ATS detection pipeline against a URL. Returns the detected ATS type and slug, or 'manual' if no supported ATS is found.",
      input_schema: {
        type: "object" as const,
        properties: {
          url: { type: "string", description: "The careers page URL to check" },
        },
        required: ["url"],
      },
    },
    {
      name: "update_company_ats",
      description:
        "Commit your finding to the database. Always call this once you have enough information — even if you couldn't find anything.",
      input_schema: {
        type: "object" as const,
        properties: {
          action: {
            type: "string",
            enum: ["updated", "no_change", "empty_board", "unknown"],
            description:
              "updated = found a working ATS URL and submitting it for update; no_change = same ATS, may need manual fix; empty_board = company has no active jobs board (defunct/acquired/hiring freeze); unknown = couldn't determine",
          },
          new_careers_url: {
            type: "string",
            description: "Required when action=updated. The new working careers page URL.",
          },
          reasoning: {
            type: "string",
            description: "1-2 sentences explaining what you found.",
          },
        },
        required: ["action", "reasoning"],
      },
    },
  ];

  // We'll request web_search via the beta header alongside our custom tools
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
2. If that fails or returns manual, use web_search to find the company's current careers/jobs page. Search for "${company.name} careers jobs site" or "${company.name} open positions".
3. If you find a new URL, try detect_ats on it to confirm the ATS.
4. Call update_company_ats with your finding.

Supported ATS types: greenhouse, lever, ashby, workday, workable, recruitee, homerun, rippling, phenom, teamtailor, smartrecruiters, bamboohr, breezy, icims, manual.`,
    },
  ];

  let finalResult: CompanyInvestigationResult = {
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
        tools: [
          // Web search built-in tool (Anthropic-hosted, no client-side execution needed)
          { type: "web_search_20250305", name: "web_search" },
          ...tools,
        ],
        messages,
      },
      { headers: { "anthropic-beta": "web-search-2025-03-05" } },
    );

    messages.push({ role: "assistant", content: response.content });

    if (response.stop_reason === "end_turn") break;

    if (response.stop_reason === "tool_use") {
      const toolResults: Anthropic.ToolResultBlockParam[] = [];
      let done = false;

      for (const block of response.content) {
        if (block.type !== "tool_use") continue;

        if (block.name === "web_search") {
          // Server-side tool — Anthropic executes the search and includes results
          // in the response content. We just need to acknowledge it to continue.
          toolResults.push({
            type: "tool_result",
            tool_use_id: block.id,
            content: "Search executed by Anthropic.",
          });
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
          const input = block.input as {
            action: string;
            new_careers_url?: string;
            reasoning: string;
          };

          let usersAffected = 0;
          let resolvedAtsType: string | undefined;
          let resolvedSlug: string | undefined;
          let toolResultContent = "Recorded.";

          if (input.action === "updated" && input.new_careers_url) {
            try {
              const detected = await detectAtsFromUrl(input.new_careers_url);
              if ("atsType" in detected && detected.atsType !== "manual") {
                // Verify the board actually exists — detectAtsFromUrl only
                // pattern-matches the URL and won't catch stale/invented slugs.
                const boardLive = await verifyBoardExists(detected.atsType, detected.slug);
                if (!boardLive) {
                  toolResultContent = `Board API returned an error for ${detected.atsType}/${detected.slug} — not updating.`;
                  finalResult = {
                    ...company,
                    action: "no_change",
                    reasoning: `${input.reasoning} (board API verification failed — slug may not exist)`,
                  };
                } else {
                  resolvedAtsType = detected.atsType;
                  resolvedSlug = detected.slug;
                  usersAffected = await updateCompanyInDb(
                    company.slug,
                    company.atsType,
                    detected.atsType,
                    detected.slug,
                  );
                  toolResultContent = `Updated ${usersAffected} record(s) to ${detected.atsType}.`;
                  finalResult = {
                    ...company,
                    action: "updated",
                    newAtsType: resolvedAtsType,
                    newSlug: resolvedSlug,
                    usersAffected,
                    reasoning: input.reasoning,
                  };
                }
              } else {
                toolResultContent = "URL provided but no supported ATS detected — no update made.";
                finalResult = {
                  ...company,
                  action: "no_change",
                  reasoning: `${input.reasoning} (URL found but ATS not identifiable)`,
                };
              }
            } catch (err) {
              toolResultContent = `Detection error: ${String(err)}`;
              finalResult = { ...company, action: "unknown", reasoning: input.reasoning };
            }
          } else {
            finalResult = {
              ...company,
              action: input.action as CompanyInvestigationResult["action"],
              reasoning: input.reasoning,
            };
          }

          toolResults.push({
            type: "tool_result",
            tool_use_id: block.id,
            content: toolResultContent,
          });
          done = true;
        }
      }

      if (toolResults.length > 0) {
        messages.push({ role: "user", content: toolResults });
      }

      if (done) break;
    }
  }

  return finalResult;
}

// ── Board existence check ─────────────────────────────────────────────────────
// detectAtsFromUrl only pattern-matches the URL — it doesn't confirm the board
// actually exists. This hits the ATS's public API to verify before committing.

async function verifyBoardExists(atsType: string, slug: string): Promise<boolean> {
  const BOARD_APIS: Record<string, string> = {
    greenhouse:     `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=false`,
    lever:          `https://api.lever.co/v0/postings/${slug}?mode=json`,
    ashby:          `https://api.ashbyhq.com/posting-api/job-board/${slug}`,
    workable:       `https://apply.workable.com/api/v1/widget/accounts/${slug}`,
    recruitee:      `https://api.recruitee.com/c/${slug}/offers`,
    smartrecruiters:`https://api.smartrecruiters.com/v1/companies/${slug}/postings?limit=1`,
  };
  const url = BOARD_APIS[atsType];
  if (!url) return true; // can't verify — allow through
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    return res.ok;
  } catch {
    return false;
  }
}

// ── DB helper ─────────────────────────────────────────────────────────────────

async function updateCompanyInDb(
  oldSlug: string,
  oldAtsType: string,
  newAtsType: string,
  newSlug: string,
): Promise<number> {
  const result = await prisma.company.updateMany({
    where: { slug: oldSlug, atsType: oldAtsType },
    data: {
      atsType: newAtsType,
      slug: newSlug,
      consecutiveZeroRuns: 0,
      lastScrapeWarning: null,
      healthAgentCheckedAt: null, // reset so it can be re-checked if it breaks again
    },
  });
  console.log(
    `[health-agent] DB updated: ${oldAtsType}/${oldSlug} → ${newAtsType}/${newSlug} (${result.count} rows)`,
  );
  return result.count;
}
