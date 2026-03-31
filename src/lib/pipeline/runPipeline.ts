import { prisma } from "@/lib/prisma";
import { scrapeCompany } from "@/lib/scrapers";
import type { RawJob } from "@/lib/scrapers";
import { htmlToText } from "@/lib/scrapers/greenhouse";
import { scrapeManual, fetchManualJobDetails } from "@/lib/scrapers/manual";
import { prefilter } from "./prefilter";
import { prescreenByTitle } from "./titlePrescreen";
import { scoreJobs } from "./scorer";
import { sendDigestEmail } from "./emailDigest";
import { sendNoMatchesEmail } from "@/lib/email/sendNoMatchesEmail";
import { generateCompanySuggestions, type CompanySuggestion } from "./generateCompanySuggestions";
import { MIN_RELEVANCE_SCORE } from "@/lib/constants";
import type { ParsedPreferences, CompanyStat } from "@/types";

export interface PipelineResult {
  digestId: number;
  scraped: number;
  filtered: number;
  scored: number;
  emailSent: boolean;
  emailError?: string;
  scrapeErrors: { company: string; error: string }[];
  scorerErrors: string[];
  companyStats: CompanyStat[];
}

export async function runPipeline(userId: string, userEmail: string): Promise<PipelineResult> {
  const digest = await prisma.digest.create({
    data: { totalScraped: 0, totalFiltered: 0, totalScored: 0, userId },
  });

  try {
    // ── Step 0: Purge stale jobs (not seen in > 2 weeks) ──────────────────
    const twoWeeksAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
    const { count: purged } = await prisma.job.deleteMany({
      where: { scrapedAt: { lt: twoWeeksAgo }, company: { userId } },
    });
    if (purged > 0) {
      console.log(`[pipeline] Purged ${purged} stale job(s) not seen in > 2 weeks`);
    }

    // ── Step 1: Load config ────────────────────────────────────────────────
    const [companies, rawPrefs, resumes] = await Promise.all([
      prisma.company.findMany({ where: { isActive: true, userId } }),
      prisma.preferences.findUnique({ where: { userId } }),
      prisma.resume.findMany({ where: { userId }, select: { name: true, extractedText: true } }),
    ]);

    const prefs: ParsedPreferences = rawPrefs
      ? {
          id: rawPrefs.id,
          targetRoles: JSON.parse(rawPrefs.targetRoles),
          keywords: JSON.parse(rawPrefs.keywords),
          seniorityLevels: JSON.parse(rawPrefs.seniorityLevels),
          targetLocations: JSON.parse(rawPrefs.targetLocations),
          excludedCategories: JSON.parse(rawPrefs.excludedCategories),
          learnedInsights: rawPrefs.learnedInsights,
          candidateProfile: rawPrefs.candidateProfile,
          salaryMin: rawPrefs.salaryMin,
          salaryMax: rawPrefs.salaryMax,
        }
      : {
          id: 0,
          targetRoles: [],
          keywords: [],
          seniorityLevels: [],
          targetLocations: [],
          excludedCategories: [],
          learnedInsights: null,
          candidateProfile: null,
          salaryMin: null,
          salaryMax: null,
        };

    // ── Step 2 & 3: Scrape companies sequentially, deduplicate and persist ──
    // Sequential (not parallel) to ensure at most one Playwright/Chromium
    // instance is running at a time, preventing OOM on constrained hosts.
    const newJobIds: number[] = [];
    const scrapeErrors: { company: string; error: string }[] = [];
    const companyStats: CompanyStat[] = [];
    let totalScraped = 0;

    for (const company of companies) {
      let jobs: RawJob[];
      let scrapeWarning: string | undefined;

      try {
        if (company.atsType === "manual") {
          const result = await scrapeManual(company.slug, prefs);
          jobs = result.jobs;
          scrapeWarning = result.warning;
          await prisma.company.update({
            where: { id: company.id },
            data: {
              lastScrapeWarning: scrapeWarning ?? null,
              lastScrapePaginated: result.paginated ?? false,
            },
          });
        } else {
          jobs = await scrapeCompany(company.atsType, company.slug, prefs);
        }
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        console.error(`[pipeline] Scrape error for ${company.name}:`, err);
        scrapeErrors.push({ company: company.name, error: errMsg });
        companyStats.push({ companyId: company.id, companyName: company.name, scraped: 0, newJobs: 0, error: errMsg });
        await prisma.company.update({
          where: { id: company.id },
          data: {
            lastScrapeWarning: errMsg,
            lastScrapeCount: 0,
            consecutiveZeroRuns: { increment: 1 },
          },
        });
        continue;
      }

      // Track consecutive zero-result runs (for health monitoring)
      await prisma.company.update({
        where: { id: company.id },
        data: {
          consecutiveZeroRuns: jobs.length > 0 ? 0 : { increment: 1 },
          lastScrapeCount: jobs.length,
        },
      });

      totalScraped += jobs.length;

      // Find which externalIds already exist for this company
      const existingIds = new Set(
        (
          await prisma.job.findMany({
            where: {
              companyId: company.id,
              externalId: { in: jobs.map((j) => j.externalId) },
            },
            select: { externalId: true },
          })
        ).map((j) => j.externalId)
      );

      let newForCompany = 0;
      for (const raw of jobs) {
        const descriptionText = raw.descriptionHtml ? htmlToText(raw.descriptionHtml) : null;
        const isNew = !existingIds.has(raw.externalId);

        const job = await prisma.job.upsert({
          where: { companyId_externalId: { companyId: company.id, externalId: raw.externalId } },
          update: { scrapedAt: new Date() },
          create: {
            companyId: company.id,
            externalId: raw.externalId,
            title: raw.title,
            location: raw.location,
            department: raw.department,
            descriptionHtml: raw.descriptionHtml,
            descriptionText,
            url: raw.url,
            postedAt: raw.postedAt,
          },
        });

        if (isNew) {
          newJobIds.push(job.id);
          newForCompany++;
        }
      }

      companyStats.push({
        companyId: company.id,
        companyName: company.name,
        scraped: jobs.length,
        newJobs: newForCompany,
        ...(scrapeWarning && { warning: scrapeWarning }),
      });
    }

    // Persist scrape errors to errorMessage so they surface in the admin errors table
    const scrapeErrorSummary = scrapeErrors.length > 0
      ? `Scrape errors (${scrapeErrors.length}): ${scrapeErrors.map((e) => `${e.company}: ${e.error}`).join(" | ")}`
      : undefined;

    await prisma.digest.update({
      where: { id: digest.id },
      data: {
        totalScraped,
        companyStats: JSON.stringify(companyStats),
        ...(scrapeErrorSummary && { errorMessage: scrapeErrorSummary }),
      },
    });

    // ── Step 4: Pre-filter ─────────────────────────────────────────────────
    const newJobs = await prisma.job.findMany({
      where: { id: { in: newJobIds } },
      include: { company: true },
    });

    let totalFiltered = 0;
    const jobsToScore: typeof newJobs = [];

    for (const job of newJobs) {
      const { excluded, reason } = prefilter(job.title, job.department, job.location, prefs.excludedCategories, prefs.targetLocations);
      if (excluded) {
        await prisma.job.update({
          where: { id: job.id },
          data: { isPrefiltered: true, prefilteredBy: reason },
        });
        totalFiltered++;
      } else {
        jobsToScore.push(job);
      }
    }

    await prisma.digest.update({ where: { id: digest.id }, data: { totalFiltered } });

    // Pick up any previously-unscored jobs (e.g. from a prior run where the scorer failed)
    const unstored = await prisma.job.findMany({
      where: { company: { userId }, isPrefiltered: false, relevanceScore: null, id: { notIn: newJobIds } },
      include: { company: true },
      take: 200,
    });
    jobsToScore.push(...unstored);

    // ── Step 4b: Flash Lite title pre-screen (skipped when ≤ 50 candidates) ─
    const prescreened = await prescreenByTitle(jobsToScore, resumes, prefs);
    if (prescreened.length < jobsToScore.length) {
      console.log(`[pipeline] Title pre-screen: ${jobsToScore.length} → ${prescreened.length} candidates`);
    }

    // ── Step 4c: Fetch detail pages for manual stubs that survived ───────────
    // Manual scraper returns stubs (descriptionHtml: null) for link-extracted jobs.
    // Now that we know which ones are worth scoring, fetch only those pages.
    const manualStubs = prescreened.filter(
      (j) => j.company.atsType === "manual" && !j.descriptionHtml,
    );
    if (manualStubs.length > 0) {
      console.log(`[pipeline] Fetching detail pages for ${manualStubs.length} manual stub(s)`);
      const details = await fetchManualJobDetails(
        manualStubs.map((j) => ({ id: j.id, url: j.url, title: j.title })),
      );
      for (const { id, title, descriptionHtml } of details) {
        const job = prescreened.find((j) => j.id === id);
        if (!job) continue;
        const descriptionText = descriptionHtml ? htmlToText(descriptionHtml) : null;
        job.title = title;
        job.descriptionHtml = descriptionHtml;
        job.descriptionText = descriptionText;
        await prisma.job.update({
          where: { id },
          data: { title, descriptionHtml, descriptionText },
        });
      }
    }

    // ── Step 5: Score with Gemini ─────────────────────────────────────────
    // Drop manual stubs that still have no description after detail fetching — they're
    // unfetchable pages (paywalls, auth walls, etc.) and produce "Not a job posting" noise.
    const jobsToScoreFinal = prescreened.filter(
      (j) => j.company.atsType !== "manual" || j.descriptionHtml != null,
    );
    if (jobsToScoreFinal.length < prescreened.length) {
      console.log(`[pipeline] Dropped ${prescreened.length - jobsToScoreFinal.length} manual stub(s) with no description`);
    }

    // Gemini Flash approximate pricing — $1.00/M input, $4.00/M output (update if model changes)
    const COST_PER_INPUT_TOKEN = 1.00 / 1_000_000;
    const COST_PER_OUTPUT_TOKEN = 4.00 / 1_000_000;

    const { scored, scorerErrors, inputTokens, outputTokens } = await scoreJobs(jobsToScoreFinal, resumes, prefs, prefs.candidateProfile);
    const apiCostUsd = inputTokens * COST_PER_INPUT_TOKEN + outputTokens * COST_PER_OUTPUT_TOKEN;

    for (const { jobId, relevanceScore, claudeNote } of scored) {
      await prisma.job.update({
        where: { id: jobId },
        data: { relevanceScore, claudeNote },
      });
    }

    await prisma.digest.update({
      where: { id: digest.id },
      data: { totalScored: scored.length, totalInputTokens: inputTokens, totalOutputTokens: outputTokens, apiCostUsd },
    });

    // ── Step 6: Build and send email ───────────────────────────────────────
    const scoredJobIds = scored.map((s) => s.jobId);
    const scoredJobs = await prisma.job.findMany({
      where: { id: { in: scoredJobIds } },
      include: { company: true },
    });

    const qualifyingCount = scoredJobs.filter(
      (j) => (j.relevanceScore ?? 0) >= MIN_RELEVANCE_SCORE,
    ).length;

    // ── Update consecutive zero-match streak ───────────────────────────────
    const newStreak = qualifyingCount > 0 ? 0 : (rawPrefs?.consecutiveZeroMatchRuns ?? 0) + 1;
    await prisma.preferences.update({
      where: { userId },
      data: { consecutiveZeroMatchRuns: newStreak },
    });

    // Generate company suggestions every 14 days if user has ≥ 3 active companies
    let companySuggestions: CompanySuggestion[] = [];
    try {
      const prefsForSuggestions = await prisma.preferences.findUnique({
        where: { userId },
        select: { suggestionsLastGeneratedAt: true },
      });
      const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
      const shouldSuggest =
        companies.length >= 3 &&
        (prefsForSuggestions?.suggestionsLastGeneratedAt == null ||
          prefsForSuggestions.suggestionsLastGeneratedAt < fourteenDaysAgo);

      if (shouldSuggest) {
        companySuggestions = await generateCompanySuggestions(userId);
        if (companySuggestions.length > 0) {
          console.log(`[pipeline] Generated ${companySuggestions.length} company suggestions for ${userEmail}`);
        }
      }
    } catch (err) {
      console.error("[pipeline] Company suggestions error:", err);
      // non-fatal — continue without suggestions
    }

    let emailSentAt: Date | null = null;
    let emailError: string | undefined;

    if (qualifyingCount > 0) {
      // Normal digest — has matches
      try {
        await sendDigestEmail(
          scoredJobs,
          { scraped: totalScraped, filtered: totalFiltered, scored: scored.length, companyStats },
          userEmail,
          digest.id,
          companySuggestions,
          userId,
        );
        emailSentAt = new Date();
      } catch (emailErr) {
        emailError = emailErr instanceof Error ? emailErr.message : String(emailErr);
        console.error("[pipeline] Email send failed:", emailErr);
      }
    } else if (newStreak === 3) {
      // Third consecutive zero-match run — send the nudge once
      try {
        await sendNoMatchesEmail(userEmail, companies.length, userId);
        emailSentAt = new Date();
        console.log(`[pipeline] No-matches nudge sent to ${userEmail} (${companies.length} active companies)`);
      } catch (emailErr) {
        emailError = emailErr instanceof Error ? emailErr.message : String(emailErr);
        console.error("[pipeline] No-matches email failed:", emailErr);
      }
    } else {
      console.log(`[pipeline] 0 matches (streak: ${newStreak}) — skipping email for ${userEmail}`);
    }

    // ── Step 7: Save DigestJob records ─────────────────────────────────────
    for (const job of scoredJobs) {
      await prisma.digestJob.create({
        data: {
          digestId: digest.id,
          jobId: job.id,
          relevanceScore: job.relevanceScore ?? 0,
          claudeNote: job.claudeNote,
        },
      });
    }

    await prisma.digest.update({
      where: { id: digest.id },
      data: { emailSentAt },
    });

    console.log(
      `[pipeline] Done. Scraped: ${totalScraped}, Filtered: ${totalFiltered}, Scored: ${scored.length}, Emailed: ${emailSentAt ? "yes" : "no"}`
    );

    return {
      digestId: digest.id,
      scraped: totalScraped,
      filtered: totalFiltered,
      scored: scored.length,
      emailSent: emailSentAt !== null,
      emailError,
      scrapeErrors,
      scorerErrors,
      companyStats,
    };
  } catch (err) {
    await prisma.digest.update({
      where: { id: digest.id },
      data: { errorMessage: String(err) },
    });
    throw err;
  }
}
