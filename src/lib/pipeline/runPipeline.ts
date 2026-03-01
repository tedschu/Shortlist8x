import { prisma } from "@/lib/prisma";
import { scrapeCompany } from "@/lib/scrapers";
import { htmlToText } from "@/lib/scrapers/greenhouse";
import { prefilter } from "./prefilter";
import { scoreJobs } from "./scorer";
import { sendDigestEmail } from "./emailDigest";
import { generateCompanySuggestions, type CompanySuggestion } from "./generateCompanySuggestions";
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
          salaryMin: null,
          salaryMax: null,
        };

    // ── Step 2: Scrape all companies in parallel ───────────────────────────
    const scrapeResults = await Promise.allSettled(
      companies.map((company) => scrapeCompany(company.atsType, company.slug, prefs).then((jobs) => ({ company, jobs })))
    );

    // ── Step 3: Deduplicate and persist new jobs ───────────────────────────
    const newJobIds: number[] = [];
    const scrapeErrors: { company: string; error: string }[] = [];
    const companyStats: CompanyStat[] = [];
    let totalScraped = 0;

    for (const result of scrapeResults) {
      if (result.status === "rejected") {
        const idx = scrapeResults.indexOf(result);
        const company = companies[idx];
        const companyName = company?.name ?? "Unknown";
        const errMsg = result.reason instanceof Error ? result.reason.message : String(result.reason);
        console.error(`[pipeline] Scrape error for ${companyName}:`, result.reason);
        scrapeErrors.push({ company: companyName, error: errMsg });
        if (company) {
          companyStats.push({ companyId: company.id, companyName, scraped: 0, newJobs: 0, error: errMsg });
        }
        continue;
      }

      const { company, jobs } = result.value;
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
      });
    }

    await prisma.digest.update({
      where: { id: digest.id },
      data: { totalScraped, companyStats: JSON.stringify(companyStats) },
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

    // ── Step 5: Score with Gemini ─────────────────────────────────────────
    // Gemini Flash approximate pricing — $0.10/M input, $0.40/M output (update if model changes)
    const COST_PER_INPUT_TOKEN = 0.10 / 1_000_000;
    const COST_PER_OUTPUT_TOKEN = 0.40 / 1_000_000;

    const { scored, scorerErrors, inputTokens, outputTokens } = await scoreJobs(jobsToScore, resumes, prefs, prefs.learnedInsights);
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
    try {
      await sendDigestEmail(
        scoredJobs,
        { scraped: totalScraped, filtered: totalFiltered, scored: scored.length, companyStats },
        userEmail,
        digest.id,
        companySuggestions
      );
      emailSentAt = new Date();
    } catch (emailErr) {
      emailError = emailErr instanceof Error ? emailErr.message : String(emailErr);
      console.error("[pipeline] Email send failed:", emailErr);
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
