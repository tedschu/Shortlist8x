import type { Company, Job, Preferences, Resume, Digest, DigestJob } from "@prisma/client";

// Re-export Prisma types for convenience
export type { Company, Job, Preferences, Resume, Digest, DigestJob };

// The shape each scraper must return
export interface RawJob {
  externalId: string;
  title: string;
  location: string | null;
  department: string | null;
  descriptionHtml: string | null;
  url: string;
  postedAt: Date | null;
}

// Preferences with arrays deserialized (as opposed to raw JSON strings)
export interface ParsedPreferences {
  id: number;
  targetRoles: string[];
  keywords: string[];
  seniorityLevels: string[];
  targetLocations: string[];
  excludedCategories: string[];
  learnedInsights?: string | null;
  candidateProfile?: string | null;
  candidateProfileUpdatedAt?: Date | string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
}

// Per-company breakdown stored as JSON on each Digest
export interface CompanyStat {
  companyId: number;
  companyName: string;
  scraped: number;
  newJobs: number;
  error?: string;
  warning?: string;
}

// Digest detail: a scored job enriched with company info
export type JobWithCompany = Job & { company: Company };

// Full digest with nested scored jobs
export type DigestWithJobs = Digest & {
  digestJobs: (DigestJob & { job: JobWithCompany })[];
};
