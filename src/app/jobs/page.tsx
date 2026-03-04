import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import JobsTable from "@/components/jobs/JobsTable";
import CompanyFilter from "@/components/jobs/CompanyFilter";
import Pagination from "@/components/jobs/Pagination";

const PAGE_SIZE = 20;

type Props = { searchParams: Promise<{ company?: string; page?: string }> };

export default async function JobsPage({ searchParams }: Props) {
  const session = await getServerSession(authOptions);
  const userId = session!.user!.id;

  const { company, page: pageParam } = await searchParams;
  const companyId = company ? parseInt(company) : undefined;
  const page = Math.max(1, parseInt(pageParam ?? "1") || 1);
  const skip = (page - 1) * PAGE_SIZE;

  const where = {
    company: { userId },
    isPrefiltered: false,
    relevanceScore: { not: null as null },
    ...(companyId ? { companyId } : {}),
  };

  const [companies, jobs, total] = await Promise.all([
    prisma.company.findMany({
      where: { userId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.job.findMany({
      where,
      include: {
        company: { select: { id: true, name: true } },
        digestJobs: {
          orderBy: { id: "desc" },
          take: 1,
          select: { id: true, digestId: true, rating: true, ratingNote: true },
        },
      },
      orderBy: [{ relevanceScore: "desc" }, { scrapedAt: "desc" }],
      take: PAGE_SIZE,
      skip,
    }),
    prisma.job.count({ where }),
  ]);

  const totalPages = Math.ceil(total / PAGE_SIZE);
  const companyName = companyId ? companies.find((c) => c.id === companyId)?.name : undefined;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Jobs</h1>
        <p className="mt-1 text-sm text-gray-500">
          {companyName
            ? `AI-scored jobs for ${companyName}, sorted by relevance.`
            : "AI-scored jobs across all your companies, sorted by relevance."}
        </p>
      </div>

      <CompanyFilter companies={companies} selectedCompanyId={companyId} />

      {total === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500">
          {companyId
            ? "No scored jobs for this company yet."
            : "No scored jobs yet. Run the pipeline from the Dashboard to get started."}
        </div>
      ) : (
        <>
          <JobsTable jobs={jobs} />
          <Pagination
            page={page}
            totalPages={totalPages}
            total={total}
            pageSize={PAGE_SIZE}
            companyId={companyId}
          />
        </>
      )}
    </div>
  );
}
