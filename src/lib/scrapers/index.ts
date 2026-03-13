import type { RawJob, ParsedPreferences } from "@/types";
import { scrapeGreenhouse } from "./greenhouse";
import { scrapelever } from "./lever";
import { scrapeAshby } from "./ashby";
import { scrapeManual } from "./manual";
import { scrapeWorkday } from "./workday";
import { scrapeWorkable } from "./workable";
import { scrapeRecruitee } from "./recruitee";
import { scrapeHomerun } from "./homerun";
import { scrapeRippling } from "./rippling";
import { scrapePhenom } from "./phenom";
import { scrapeTeamtailor } from "./teamtailor";
import { scrapeSmartRecruiters } from "./smartrecruiters";
import { scrapeBambooHR } from "./bamboohr";
import { scrapeBreezy } from "./breezy";
import { scrapeIcims } from "./icims";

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
    case "workday":
      return scrapeWorkday(slug);
    case "workable":
      return scrapeWorkable(slug);
    case "recruitee":
      return scrapeRecruitee(slug);
    case "homerun":
      return scrapeHomerun(slug, prefs);
    case "rippling":
      return scrapeRippling(slug, prefs);
    case "phenom":
      return scrapePhenom(slug);
    case "teamtailor":
      return scrapeTeamtailor(slug);
    case "smartrecruiters":
      return scrapeSmartRecruiters(slug);
    case "bamboohr":
      return scrapeBambooHR(slug);
    case "breezy":
      return scrapeBreezy(slug);
    case "icims":
      return scrapeIcims(slug);
    case "manual":
      return scrapeManual(slug, prefs).then((r) => r.jobs);
    default:
      console.warn(
        `[Shortlist8x] Unknown ATS type "${atsType}" for slug "${slug}". Skipping.`,
      );
      return [];
  }
}
