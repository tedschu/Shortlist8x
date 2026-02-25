"use client";

import { useRouter } from "next/navigation";

interface Company {
  id: number;
  name: string;
}

export default function CompanyFilter({
  companies,
  selectedCompanyId,
}: {
  companies: Company[];
  selectedCompanyId?: number;
}) {
  const router = useRouter();

  function handleChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const val = e.target.value;
    router.push(val ? `/jobs?company=${val}` : "/jobs");
  }

  return (
    <div className="flex items-center gap-3">
      <label className="text-sm font-medium text-gray-600 whitespace-nowrap">
        Filter by company
      </label>
      <select
        value={selectedCompanyId ?? ""}
        onChange={handleChange}
        className="rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
      >
        <option value="">All companies</option>
        {companies.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </div>
  );
}
