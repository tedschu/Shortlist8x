import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import CompanyList from "@/components/companies/CompanyList";

export default async function CompaniesPage() {
  const session = await getServerSession(authOptions);
  const userId = session!.user!.id;
  const companies = await prisma.company.findMany({ where: { userId }, orderBy: { name: "asc" } });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Companies</h1>
        <p className="mt-1 text-sm text-gray-500">
          Manage the companies whose job boards are tracked daily.
        </p>
      </div>
      <CompanyList initialCompanies={companies} />
    </div>
  );
}
