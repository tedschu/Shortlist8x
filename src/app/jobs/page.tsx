import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import JobsTable from "@/components/jobs/JobsTable";
import CompanyFilter from "@/components/jobs/CompanyFilter";

type Props = { searchParams: Promise<{ company?: string }> };

export default async function JobsPage({ searchParams }: Props) {
  const session = await getServerSession(authOptions);
  const userId = session!.user!.id;

  const { company } = await searchParams;
  const companyId = company ? parseInt(company) : undefined;

  const [companies, jobs] = await Promise.all([
    prisma.company.findMany({
      where: { userId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.job.findMany({
      where: {
        company: { userId },
        ...(companyId
          ? { companyId }
          : { isPrefiltered: false }),
      },
      include: {
        company: { select: { id: true, name: true } },
        digestJobs: {
          orderBy: { id: "desc" },
          take: 1,
          select: { id: true, digestId: true, rating: true, ratingNote: true },
        },
      },
      orderBy: [{ relevanceScore: "desc" }, { scrapedAt: "desc" }],
      take: companyId ? 500 : 200,
    }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Jobs</h1>
        <p className="mt-1 text-sm text-gray-500">
          {companyId
            ? `All scraped jobs for ${companies.find((c) => c.id === companyId)?.name ?? "selected company"}, sorted by score.`
            : "All scraped job postings, sorted by relevance score."}
        </p>
      </div>

      <CompanyFilter companies={companies} selectedCompanyId={companyId} />

      {jobs.length === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500">
          {companyId
            ? "No jobs scraped for this company yet."
            : "No jobs scraped yet. Run the pipeline from the Dashboard to get started."}
        </div>
      ) : (
        <JobsTable jobs={jobs} />
      )}
    </div>
  );
}
