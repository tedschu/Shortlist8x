import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { PrismaClient, Prisma } from "@prisma/client";
import { scrapeCompany } from "@/lib/scrapers";
import { scrapeManual } from "@/lib/scrapers/manual";
import { htmlToText } from "@/lib/scrapers/greenhouse";
import { runPipeline } from "@/lib/pipeline/runPipeline";

type McpUser = { id: string; email: string; name: string | null };

function companyHealth(c: {
  isActive: boolean;
  urlVerified: boolean;
  steelFailCount: number;
  consecutiveZeroRuns: number;
  lastScrapeWarning: string | null;
}): "green" | "amber" | "red" {
  if (!c.isActive || !c.urlVerified || c.steelFailCount >= 3 || c.consecutiveZeroRuns >= 5) return "red";
  if (c.lastScrapeWarning || c.consecutiveZeroRuns > 0 || c.steelFailCount > 0) return "amber";
  return "green";
}

function ratingFromStatus(status: "applied" | "saved" | "dismissed"): string {
  if (status === "applied") return "great";
  if (status === "saved") return "ok";
  return "poor";
}

export function createMcpServer(prisma: PrismaClient, user: McpUser): McpServer {
  const server = new McpServer({ name: "shortlist8x-mcp", version: "1.0.0" });

  // ── get_job_digest ────────────────────────────────────────────────────────
  server.tool(
    "get_job_digest",
    "Returns scored job matches from a digest. Defaults to the most recent digest. Use minScore to filter by quality.",
    {
      digestId: z.number().int().optional().describe("Specific digest ID. Omit for latest."),
      minScore: z.number().min(0).max(10).optional().describe("Minimum relevance score 0–10."),
    },
    async ({ digestId, minScore }) => {
      const digest = digestId
        ? await prisma.digest.findFirst({ where: { id: digestId, userId: user.id } })
        : await prisma.digest.findFirst({ where: { userId: user.id }, orderBy: { ranAt: "desc" } });

      if (!digest) {
        return { content: [{ type: "text", text: "No digest found." }] };
      }

      const digestJobs = await prisma.digestJob.findMany({
        where: {
          digestId: digest.id,
          ...(minScore !== undefined && { relevanceScore: { gte: minScore } }),
        },
        include: { job: { include: { company: true } } },
        orderBy: { relevanceScore: "desc" },
      });

      const result = {
        digestId: digest.id,
        ranAt: digest.ranAt,
        totalScraped: digest.totalScraped,
        totalFiltered: digest.totalFiltered,
        totalScored: digest.totalScored,
        jobs: digestJobs.map((dj) => ({
          digestJobId: dj.id,
          jobId: dj.jobId,
          title: dj.job.title,
          company: dj.job.company.name,
          location: dj.job.location,
          url: dj.job.url,
          score: dj.relevanceScore,
          note: dj.claudeNote,
          rating: dj.rating,
          ratingNote: dj.ratingNote,
        })),
      };

      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    }
  );

  // ── get_target_companies ──────────────────────────────────────────────────
  server.tool(
    "get_target_companies",
    "Returns the user's company watchlist with scrape health status (green/amber/red). Red means the scraper is failing or inactive.",
    {},
    async () => {
      const companies = await prisma.company.findMany({
        where: { userId: user.id },
        orderBy: { name: "asc" },
      });

      const result = companies.map((c) => ({
        id: c.id,
        name: c.name,
        atsType: c.atsType,
        health: companyHealth(c),
        isActive: c.isActive,
        lastScrapeCount: c.lastScrapeCount,
        consecutiveZeroRuns: c.consecutiveZeroRuns,
        lastScrapeWarning: c.lastScrapeWarning,
      }));

      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    }
  );

  // ── search_jobs ───────────────────────────────────────────────────────────
  server.tool(
    "search_jobs",
    "Search across all scraped jobs by title keyword, location, or seniority level.",
    {
      query: z.string().optional().describe("Keyword to match in job title."),
      location: z.string().optional().describe("Filter by location (partial match)."),
      seniority: z.string().optional().describe("Seniority keyword to match in title (e.g. 'Senior', 'Lead')."),
      companyId: z.number().int().optional().describe("Limit results to a specific company ID."),
      limit: z.number().int().min(1).max(100).optional().default(25),
    },
    async ({ query, location, seniority, companyId, limit }) => {
      const andConditions: Prisma.JobWhereInput[] = [
        { company: { userId: user.id } },
      ];
      if (companyId) andConditions.push({ companyId });
      if (query) andConditions.push({ title: { contains: query, mode: "insensitive" } });
      if (seniority) andConditions.push({ title: { contains: seniority, mode: "insensitive" } });
      if (location) andConditions.push({ location: { contains: location, mode: "insensitive" } });

      const jobs = await prisma.job.findMany({
        where: { AND: andConditions },
        include: { company: { select: { name: true } } },
        orderBy: { scrapedAt: "desc" },
        take: limit,
      });

      const result = jobs.map((j) => ({
        jobId: j.id,
        title: j.title,
        company: j.company.name,
        companyId: j.companyId,
        location: j.location,
        url: j.url,
        firstSeenAt: j.firstSeenAt,
        scrapedAt: j.scrapedAt,
      }));

      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    }
  );

  // ── get_candidate_profile ─────────────────────────────────────────────────
  server.tool(
    "get_candidate_profile",
    "Returns the structured candidate profile and full preferences: target roles, keywords, locations, seniority, salary, and learned insights.",
    {},
    async () => {
      const prefs = await prisma.preferences.findUnique({ where: { userId: user.id } });
      if (!prefs) {
        return { content: [{ type: "text", text: "No preferences configured for this user." }] };
      }

      const result = {
        candidateProfile: prefs.candidateProfile,
        targetRoles: JSON.parse(prefs.targetRoles),
        keywords: JSON.parse(prefs.keywords),
        seniorityLevels: JSON.parse(prefs.seniorityLevels),
        targetLocations: JSON.parse(prefs.targetLocations),
        excludedCategories: JSON.parse(prefs.excludedCategories),
        salaryMin: prefs.salaryMin,
        salaryMax: prefs.salaryMax,
        learnedInsights: prefs.learnedInsights,
        scheduleEnabled: prefs.scheduleEnabled,
        scheduleCadence: prefs.scheduleCadence,
        profileLastUpdated: prefs.candidateProfileUpdatedAt,
        insightsLastRefreshed: prefs.insightsRefreshedAt,
      };

      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    }
  );

  // ── flag_job ──────────────────────────────────────────────────────────────
  server.tool(
    "flag_job",
    "Marks a job as applied, saved, or dismissed. Updates the rating on the most recent (or specified) digest entry for that job.",
    {
      jobId: z.number().int().describe("The job ID to flag."),
      status: z.enum(["applied", "saved", "dismissed"]).describe("Status to set on the job."),
      digestId: z.number().int().optional().describe("Target a specific digest. Omit to use the most recent."),
      note: z.string().optional().describe("Optional note explaining the action."),
    },
    async ({ jobId, status, digestId, note }) => {
      const digestJob = digestId
        ? await prisma.digestJob.findFirst({
            where: { jobId, digestId, digest: { userId: user.id } },
          })
        : await prisma.digestJob.findFirst({
            where: { jobId, digest: { userId: user.id } },
            orderBy: { digest: { ranAt: "desc" } },
          });

      if (!digestJob) {
        return {
          content: [{ type: "text", text: `No digest entry found for job ${jobId}.` }],
          isError: true,
        };
      }

      const rating = ratingFromStatus(status);
      await prisma.digestJob.update({
        where: { id: digestJob.id },
        data: { rating, ratingNote: note ?? status },
      });

      return {
        content: [{ type: "text", text: `Job ${jobId} flagged as "${status}".` }],
      };
    }
  );

  // ── get_application_history ───────────────────────────────────────────────
  server.tool(
    "get_application_history",
    "Returns jobs the user has rated across all digests. Filter by status to see applied, saved, or dismissed jobs.",
    {
      status: z.enum(["applied", "saved", "dismissed", "any"]).optional().default("any"),
      limit: z.number().int().min(1).max(100).optional().default(25),
    },
    async ({ status, limit }) => {
      const ratingFilter =
        status === "applied" ? "great" :
        status === "saved"   ? "ok"    :
        status === "dismissed" ? "poor" : undefined;

      const digestJobs = await prisma.digestJob.findMany({
        where: {
          digest: { userId: user.id },
          rating: ratingFilter ? ratingFilter : { not: null },
        },
        include: {
          job: { include: { company: { select: { name: true } } } },
          digest: { select: { ranAt: true } },
        },
        orderBy: { digest: { ranAt: "desc" } },
        take: limit,
      });

      const result = digestJobs.map((dj) => ({
        digestJobId: dj.id,
        jobId: dj.jobId,
        title: dj.job.title,
        company: dj.job.company.name,
        url: dj.job.url,
        score: dj.relevanceScore,
        rating: dj.rating,
        ratingNote: dj.ratingNote,
        digestDate: dj.digest.ranAt,
      }));

      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    }
  );

  // ── trigger_scrape ────────────────────────────────────────────────────────
  server.tool(
    "trigger_scrape",
    "Triggers a scrape. Without companyId runs the full pipeline (scrape + score + email). With companyId refreshes only that company's job listings.",
    {
      companyId: z.number().int().optional().describe("Scrape only this company ID. Omit to run the full pipeline."),
    },
    async ({ companyId }) => {
      if (!companyId) {
        const result = await runPipeline(user.id, user.email ?? "");
        return {
          content: [{
            type: "text",
            text: JSON.stringify({
              digestId: result.digestId,
              scraped: result.scraped,
              filtered: result.filtered,
              scored: result.scored,
              emailSent: result.emailSent,
              scrapeErrors: result.scrapeErrors,
            }, null, 2),
          }],
        };
      }

      const company = await prisma.company.findFirst({ where: { id: companyId, userId: user.id } });
      if (!company) {
        return { content: [{ type: "text", text: `Company ${companyId} not found.` }], isError: true };
      }

      const rawPrefs = await prisma.preferences.findUnique({ where: { userId: user.id } });
      const prefs = rawPrefs ? {
        id: rawPrefs.id,
        targetRoles: JSON.parse(rawPrefs.targetRoles) as string[],
        keywords: JSON.parse(rawPrefs.keywords) as string[],
        seniorityLevels: JSON.parse(rawPrefs.seniorityLevels) as string[],
        targetLocations: JSON.parse(rawPrefs.targetLocations) as string[],
        excludedCategories: JSON.parse(rawPrefs.excludedCategories) as string[],
        learnedInsights: rawPrefs.learnedInsights,
        candidateProfile: rawPrefs.candidateProfile,
        salaryMin: rawPrefs.salaryMin,
        salaryMax: rawPrefs.salaryMax,
      } : undefined;

      let jobs;
      if (company.atsType === "manual") {
        const result = await scrapeManual(company.slug, prefs);
        jobs = result.jobs;
        await prisma.company.update({
          where: { id: company.id },
          data: {
            lastScrapeWarning: result.warning ?? null,
            lastScrapePaginated: result.paginated ?? false,
          },
        });
      } else {
        jobs = await scrapeCompany(company.atsType, company.slug, prefs);
      }

      const existingIds = new Set(
        (await prisma.job.findMany({
          where: { companyId: company.id, externalId: { in: jobs.map((j) => j.externalId) } },
          select: { externalId: true },
        })).map((j) => j.externalId)
      );

      let newCount = 0;
      for (const raw of jobs) {
        const descriptionText = raw.descriptionHtml ? htmlToText(raw.descriptionHtml) : null;
        if (!existingIds.has(raw.externalId)) newCount++;
        await prisma.job.upsert({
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
      }

      await prisma.company.update({
        where: { id: company.id },
        data: {
          consecutiveZeroRuns: jobs.length > 0 ? 0 : { increment: 1 },
          lastScrapeCount: jobs.length,
        },
      });

      return {
        content: [{
          type: "text",
          text: JSON.stringify({ company: company.name, scraped: jobs.length, newJobs: newCount }, null, 2),
        }],
      };
    }
  );

  return server;
}
