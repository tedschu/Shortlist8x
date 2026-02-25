import { CATEGORY_KEYWORDS } from "@/lib/constants";

interface PrefilterResult {
  excluded: boolean;
  reason: string | null;
}

/**
 * Determines if a job should be excluded based on keyword matching and location.
 * Matches against title + department only — NOT the full description,
 * which would cause false positives (e.g. an engineering job that mentions "sales tooling").
 *
 * Location filtering: if targetLocations is non-empty and the job has a known location
 * that doesn't match any target, it's excluded. Jobs with null/empty location and
 * remote jobs always pass through.
 */
export function prefilter(
  title: string,
  department: string | null,
  location: string | null,
  excludedCategories: string[],
  targetLocations: string[]
): PrefilterResult {
  const titleLower = title.toLowerCase();
  const deptLower = (department ?? "").toLowerCase();

  // ── Category exclusion ───────────────────────────────────────────────────
  for (const category of excludedCategories) {
    const keywords = CATEGORY_KEYWORDS[category] ?? [];
    for (const keyword of keywords) {
      if (titleLower.includes(keyword) || deptLower.includes(keyword)) {
        return { excluded: true, reason: category };
      }
    }
  }

  // ── Location filtering ───────────────────────────────────────────────────
  // Skip location check if: no preferences set, or job has no listed location.
  if (targetLocations.length > 0 && location) {
    const locLower = location.toLowerCase();

    // Remote jobs always pass — most candidates want to see them regardless of location prefs
    const isRemote = locLower.includes("remote") || locLower.includes("anywhere");
    if (!isRemote) {
      const matches = targetLocations.some((target) => {
        const t = target.toLowerCase();
        return locLower.includes(t) || t.includes(locLower);
      });
      if (!matches) {
        return { excluded: true, reason: `location (${location})` };
      }
    }
  }

  return { excluded: false, reason: null };
}
