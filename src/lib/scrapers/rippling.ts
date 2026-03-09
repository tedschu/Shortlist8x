import type { RawJob, ParsedPreferences } from "@/types";
import { scrapeManual } from "./manual";

/**
 * Rippling ATS: ats.rippling.com/{slug}
 * Their career pages are JS-rendered SPAs with no public API — the manual
 * scraper's Playwright fallback handles rendering and link extraction.
 */
export async function scrapeRippling(slug: string, prefs?: ParsedPreferences): Promise<RawJob[]> {
  const url = `https://ats.rippling.com/${slug}`;
  return scrapeManual(url, prefs).then((r) => r.jobs);
}
