import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import Link from "next/link";
import Charts, { type DayPoint } from "./Charts";
import ManualCompaniesWidget, { type ManualRow } from "./ManualCompaniesWidget";
import ScrapeWarningsWidget, { type WarningRow } from "./ScrapeWarningsWidget";
import PipelineErrorsWidget, { type ErrorRow } from "./PipelineErrorsWidget";
import UsersTable, { type UserRow } from "./UsersTable";
import ScraperHealthSummary from "./ScraperHealthSummary";

const DATE_RANGES = [
  { label: "Last 7 days", value: "7" },
  { label: "Last 30 days", value: "30" },
  { label: "Last 90 days", value: "90" },
  { label: "All time", value: "" },
];

type Props = { searchParams: Promise<{ days?: string }> };

function formatDay(d: Date) {
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export default async function AdminDashboardPage({ searchParams }: Props) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.isAdmin) redirect("/");

  const { days } = await searchParams;
  const since = days ? new Date(Date.now() - parseInt(days) * 86400000) : new Date(0);

  // ── Stat cards ──────────────────────────────────────────────────────────
  const [totalUsers, activeUsers, digestStats, costAgg] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({
      where: { digests: { some: { ranAt: { gte: since } } } },
    }),
    prisma.digest.aggregate({
      where: { ranAt: { gte: since } },
      _count: { id: true },
      _sum: { totalScored: true },
    }),
    prisma.digest.aggregate({
      where: { ranAt: { gte: since }, apiCostUsd: { not: null } },
      _sum: { apiCostUsd: true },
    }),
  ]);

  const totalDigests = digestStats._count.id;
  const totalScored = digestStats._sum.totalScored ?? 0;
  const totalCost = costAgg._sum.apiCostUsd ?? 0;

  // ── Chart data (bucketed by day) ─────────────────────────────────────────
  const [rawUsers, rawDigests, rawCost] = await Promise.all([
    prisma.$queryRaw<Array<{ date: Date; count: bigint }>>(Prisma.sql`
      SELECT DATE_TRUNC('day', "createdAt") AS date, COUNT(*) AS count
      FROM "User"
      WHERE "createdAt" >= ${since}
      GROUP BY 1 ORDER BY 1
    `),
    prisma.$queryRaw<Array<{ date: Date; count: bigint }>>(Prisma.sql`
      SELECT DATE_TRUNC('day', "ranAt") AS date, COUNT(*) AS count
      FROM "Digest"
      WHERE "ranAt" >= ${since}
      GROUP BY 1 ORDER BY 1
    `),
    prisma.$queryRaw<Array<{ date: Date; cost: number | null }>>(Prisma.sql`
      SELECT DATE_TRUNC('day', "ranAt") AS date, SUM("apiCostUsd") AS cost
      FROM "Digest"
      WHERE "ranAt" >= ${since} AND "apiCostUsd" IS NOT NULL
      GROUP BY 1 ORDER BY 1
    `),
  ]);

  const usersByDay: DayPoint[] = rawUsers.map((r) => ({ date: formatDay(r.date), value: Number(r.count) }));
  const digestsByDay: DayPoint[] = rawDigests.map((r) => ({ date: formatDay(r.date), value: Number(r.count) }));
  const costByDay: DayPoint[] = rawCost.map((r) => ({ date: formatDay(r.date), value: Number(r.cost ?? 0) }));

  // ── Users table ──────────────────────────────────────────────────────────
  const usersRaw = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      email: true,
      createdAt: true,
      lastLoginAt: true,
      loginCount: true,
      _count: { select: { digests: true } },
      companies: {
        select: {
          id: true,
          name: true,
          atsType: true,
          slug: true,
          sourceUrl: true,
          isActive: true,
          urlVerified: true,
          lastScrapeWarning: true,
          lastScrapeCount: true,
        },
        orderBy: { name: "asc" },
      },
      preferences: {
        select: { targetRoles: true, targetLocations: true },
      },
    },
  });
  const users: UserRow[] = usersRaw.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    createdAt: u.createdAt.toISOString(),
    lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
    loginCount: u.loginCount,
    digestCount: u._count.digests,
    companyCount: u.companies.length,
    companies: u.companies,
    targetRoles: u.preferences ? JSON.parse(u.preferences.targetRoles) : [],
    targetLocations: u.preferences ? JSON.parse(u.preferences.targetLocations) : [],
  }));

  // ── Company slug counts (for manual ratio display) ───────────────────────
  const [manualSlugCountRaw, totalSlugCountRaw] = await Promise.all([
    prisma.$queryRaw<[{ count: bigint }]>(
      Prisma.sql`SELECT COUNT(DISTINCT slug) AS count FROM "Company" WHERE "atsType" = 'manual'`
    ),
    prisma.$queryRaw<[{ count: bigint }]>(
      Prisma.sql`SELECT COUNT(DISTINCT slug) AS count FROM "Company"`
    ),
  ]);
  const manualSlugCount = Number(manualSlugCountRaw[0].count);
  const totalSlugCount = Number(totalSlugCountRaw[0].count);

  // ── Manual companies widget ───────────────────────────────────────────────
  const manualCompaniesRaw = await prisma.$queryRaw<
    Array<{ slug: string; userCount: bigint; firstAdded: Date; lastScrapeWarning: string | null }>
  >(Prisma.sql`
    SELECT slug, COUNT(DISTINCT "userId") AS "userCount", MIN("createdAt") AS "firstAdded",
           MAX("lastScrapeWarning") AS "lastScrapeWarning"
    FROM "Company"
    WHERE "atsType" = 'manual'
    GROUP BY slug
    ORDER BY "userCount" DESC, "firstAdded" ASC
    LIMIT 50
  `);
  const manualCompanies: ManualRow[] = manualCompaniesRaw.map((r) => ({
    slug: r.slug,
    userCount: Number(r.userCount),
    firstAdded: r.firstAdded,
    lastScrapeWarning: r.lastScrapeWarning,
  }));

  // ── Scraper health summary ────────────────────────────────────────────────
  const [healthStats, lastDigestRaw] = await Promise.all([
    prisma.$queryRaw<Array<{ total: bigint; zeroRunFlagged: bigint; warned: bigint }>>(Prisma.sql`
      SELECT
        COUNT(*) FILTER (WHERE "isActive" = true) AS total,
        COUNT(*) FILTER (WHERE "isActive" = true AND "consecutiveZeroRuns" >= 3) AS "zeroRunFlagged",
        COUNT(*) FILTER (WHERE "isActive" = true AND "lastScrapeWarning" IS NOT NULL) AS warned
      FROM "Company"
      WHERE "atsType" = 'manual'
    `),
    prisma.digest.findFirst({ orderBy: { ranAt: "desc" }, select: { ranAt: true } }),
  ]);
  const health = {
    total: Number(healthStats[0].total),
    zeroRunFlagged: Number(healthStats[0].zeroRunFlagged),
    warned: Number(healthStats[0].warned),
    lastRunAt: lastDigestRaw?.ranAt ?? null,
  };

  // ── Scrape warnings widget ────────────────────────────────────────────────
  const scrapeWarningsRaw = await prisma.$queryRaw<
    Array<{ slug: string; name: string; atsType: string; userCount: bigint; lastScrapeWarning: string }>
  >(Prisma.sql`
    SELECT slug, MAX(name) AS name, "atsType",
           COUNT(DISTINCT "userId") AS "userCount",
           MAX("lastScrapeWarning") AS "lastScrapeWarning"
    FROM "Company"
    WHERE "lastScrapeWarning" IS NOT NULL
    GROUP BY slug, "atsType"
    ORDER BY "userCount" DESC, slug ASC
    LIMIT 50
  `);
  const scrapeWarnings: WarningRow[] = scrapeWarningsRaw.map((r) => ({
    slug: r.slug,
    name: r.name,
    atsType: r.atsType,
    userCount: Number(r.userCount),
    lastScrapeWarning: r.lastScrapeWarning,
  }));

  // ── Error table ──────────────────────────────────────────────────────────
  const errorsRaw = await prisma.digest.findMany({
    where: { errorMessage: { not: null }, ranAt: { gte: since } },
    include: { user: { select: { email: true } } },
    orderBy: { ranAt: "desc" },
    take: 50,
  });
  const errors: ErrorRow[] = errorsRaw.map((d) => ({
    id: d.id,
    ranAt: d.ranAt.toISOString(),
    email: d.user?.email ?? null,
    errorMessage: d.errorMessage!,
  }));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="mt-1 text-sm text-gray-500">Usage, performance, and cost across all users.</p>
      </div>

      {/* Date range filter */}
      <div className="flex items-center gap-1.5">
        <span className="text-xs font-medium text-gray-500 mr-1">Period</span>
        {DATE_RANGES.map((r) => (
          <Link
            key={r.value}
            href={r.value ? `/admin/dashboard?days=${r.value}` : "/admin/dashboard"}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              (days ?? "") === r.value
                ? "bg-indigo-600 text-white"
                : "bg-white text-gray-600 ring-1 ring-black/10 hover:bg-gray-50"
            }`}
          >
            {r.label}
          </Link>
        ))}
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { label: "Total users", value: totalUsers },
          { label: "Active users", value: activeUsers, sub: "ran ≥1 digest in period" },
          { label: "Digests run", value: totalDigests },
          { label: "Jobs AI-scored", value: totalScored },
        ].map(({ label, value, sub }) => (
          <div key={label} className="rounded-lg bg-white p-5 shadow-sm ring-1 ring-black/5">
            <p className="text-xs font-medium text-gray-500">{label}</p>
            <p className="mt-1 text-3xl font-bold text-gray-900">{value.toLocaleString()}</p>
            {sub && <p className="mt-0.5 text-xs text-gray-400">{sub}</p>}
          </div>
        ))}
      </div>

      {/* Cost card (separate so it can show dollars) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="rounded-lg bg-white p-5 shadow-sm ring-1 ring-black/5">
          <p className="text-xs font-medium text-gray-500">Estimated API cost</p>
          <p className="mt-1 text-3xl font-bold text-gray-900">${totalCost.toFixed(4)}</p>
          <p className="mt-0.5 text-xs text-gray-400">Gemini Flash (in period)</p>
        </div>
      </div>

      {/* Charts */}
      <Charts usersByDay={usersByDay} digestsByDay={digestsByDay} costByDay={costByDay} />

      {/* Users table */}
      <div>
        <h2 className="text-base font-semibold text-gray-900 mb-3">Users</h2>
        <UsersTable initialRows={users} />
      </div>

      {/* Manual companies */}
      <div>
        <h2 className="text-base font-semibold text-gray-900 mb-3">
          Manual companies
          {totalSlugCount > 0 && (
            <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
              {manualSlugCount} of {totalSlugCount} tracked
            </span>
          )}
        </h2>
        <ManualCompaniesWidget initialRows={manualCompanies} />
      </div>

      {/* Scrape warnings */}
      <div>
        <h2 className="text-base font-semibold text-gray-900 mb-3">
          Scrape warnings
          {scrapeWarnings.length > 0 && (
            <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
              {scrapeWarnings.length}
            </span>
          )}
        </h2>
        <ScraperHealthSummary
          total={health.total}
          zeroRunFlagged={health.zeroRunFlagged}
          warned={health.warned}
          lastRunAt={health.lastRunAt?.toISOString() ?? null}
        />
        <div className="mt-3">
          <ScrapeWarningsWidget initialRows={scrapeWarnings} />
        </div>
      </div>

      {/* Error table */}
      <div>
        <h2 className="text-base font-semibold text-gray-900 mb-3">
          Pipeline errors
          {errors.length > 0 && (
            <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
              {errors.length}
            </span>
          )}
        </h2>
        <PipelineErrorsWidget initialRows={errors} />
      </div>
    </div>
  );
}
