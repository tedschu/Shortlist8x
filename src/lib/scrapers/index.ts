import type { RawJob, ParsedPreferences } from "@/types";
import { scrapeGreenhouse } from "./greenhouse";
import { scrapelever } from "./lever";
import { scrapeAshby } from "./ashby";
import { scrapeManual } from "./manual";

export type { RawJob };

export async function scrapeCompany(
  atsType: string,
  slug: string,
  prefs?: ParsedPreferences,
): Promise<RawJob[]> {
  switch (atsType) {
    case "greenhouse":
      return scrapeGreenhouse(slug);
    case "lever":
      return scrapelever(slug);
    case "ashby":
      return scrapeAshby(slug);
    case "manual":
      return scrapeManual(slug, prefs);
    default:
      console.warn(
        `[Shortlist8x] Unknown ATS type "${atsType}" for slug "${slug}". Skipping.`,
      );
      return [];
  }
}
