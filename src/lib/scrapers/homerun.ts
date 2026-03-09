import type { RawJob, ParsedPreferences } from "@/types";
import { scrapeManual } from "./manual";

/**
 * Homerun has no public API — all endpoints require per-company Bearer tokens.
 * The slug is either:
 *   - A full URL (from HTML fingerprint detection on custom domains like careers.ghost.org)
 *   - A Homerun board slug (e.g. "ghost" → https://ghost.homerun.co)
 *
 * Homerun boards are JS-rendered SPAs. The manual scraper's Playwright fallback
 * handles rendering and link extraction.
 */
export async function scrapeHomerun(slug: string, prefs?: ParsedPreferences): Promise<RawJob[]> {
  const url = slug.startsWith("http") ? slug : `https://${slug}.homerun.co`;
  return scrapeManual(url, prefs).then((r) => r.jobs);
}
