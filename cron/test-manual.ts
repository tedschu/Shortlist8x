/**
 * Diagnostic script: test manual scraper stages for each manual company.
 * Run with: npx ts-node --project tsconfig.cron.json -r tsconfig-paths/register cron/test-manual.ts
 */
import path from "path";
import dotenv from "dotenv";
dotenv.config({ path: path.resolve(__dirname, "../.env.local") });
dotenv.config({ path: path.resolve(__dirname, "../.env") });

import { parse as parseHtml } from "node-html-parser";

const COMPANIES: { name: string; url: string }[] = [
  { name: "Stripe",     url: "https://stripe.com/jobs/search?teams=customer+success&office_locations=north+america--chicago" },
  { name: "Vanta",      url: "https://www.vanta.com/company/careers" },
  { name: "Microsoft",  url: "https://apply.careers.microsoft.com/careers?start=0&location=chicago+il&filter_career_discipline=product+management" },
  { name: "Tempus",     url: "https://tempus.wd5.myworkdayjobs.com/tempus_careers?locations=a8e87182ea3a1000a621d20796cc0000" },
  { name: "Relativity", url: "https://kcura.wd1.myworkdayjobs.com/external_career_site" },
  { name: "Toast",      url: "https://careers.toasttab.com/jobs/search?remote=true&department_uids%5b%5d=151a5d94af178a789ef1a79e466fc4b7" },
  { name: "Chime",      url: "https://careers.chime.com/en/jobs/?orderby=0&radius=100&location=chicago" },
  { name: "Qualtrics",  url: "https://www.qualtrics.com/careers/us/en/search-results?m=3&location=chicago%2c%20illinois%2c%20united%20states" },
  { name: "Reverb",     url: "https://ats.rippling.com/en-gb/reverb-careers/jobs" },
  { name: "Paypal",     url: "https://paypal.eightfold.ai/careers" },
];

const JOB_LINK_PATTERNS = [
  /\/jobs?\//i, /\/jobs?$/i, /\/careers?\//i, /\/openings?\//i,
  /\/positions?\//i, /\/roles?\//i, /\/posting/i, /\/opportunities?\//i,
  /\/vacancies?\//i, /\/job[-_]\d/i, /\/apply\//i,
];

function countJsonLd(html: string): number {
  const pattern = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let count = 0, match: RegExpExecArray | null;
  while ((match = pattern.exec(html)) !== null) {
    try {
      const data = JSON.parse(match[1]);
      const items = Array.isArray(data) ? data : [data];
      for (const item of items) {
        if (item?.["@type"] === "JobPosting") count++;
        if (item?.["@graph"]) {
          for (const node of item["@graph"]) {
            if (node?.["@type"] === "JobPosting") count++;
          }
        }
      }
    } catch {}
  }
  return count;
}

function countJobLinks(html: string, baseUrl: string): number {
  try {
    const root = parseHtml(html);
    const base = new URL(baseUrl);
    const seen = new Set<string>();
    for (const a of root.querySelectorAll("a[href]")) {
      const href = a.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:")) continue;
      try {
        const abs = new URL(href, base).toString().split("#")[0].replace(/\/$/, "");
        if (new URL(abs).hostname !== base.hostname) continue;
        if (seen.has(abs)) continue;
        if (!JOB_LINK_PATTERNS.some(p => p.test(abs))) continue;
        seen.add(abs);
      } catch {}
    }
    return seen.size;
  } catch {
    return 0;
  }
}

async function testStatic(name: string, url: string) {
  try {
    const res = await fetch(url, {
      redirect: "follow",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; JobTracker/1.0)" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      console.log(`  [static] HTTP ${res.status}`);
      return false;
    }
    const html = await res.text();
    const jsonLd = countJsonLd(html);
    const links = countJobLinks(html, res.url || url);
    console.log(`  [static] ${res.status} — ${html.length} bytes — ${jsonLd} JSON-LD jobs — ${links} job links`);
    return jsonLd > 0 || links > 0;
  } catch (err) {
    console.log(`  [static] FAILED: ${err}`);
    return false;
  }
}

async function testPlaywright(name: string, url: string) {
  let chromium: typeof import("playwright").chromium;
  try {
    ({ chromium } = await import("playwright"));
  } catch {
    console.log(`  [playwright] NOT INSTALLED`);
    return;
  }
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setExtraHTTPHeaders({ "User-Agent": "Mozilla/5.0 (compatible; JobTracker/1.0)" });
    let timedOut = false;
    try {
      await page.goto(url, { waitUntil: "networkidle", timeout: 25_000 });
    } catch {
      timedOut = true;
      try {
        await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15_000 });
        await page.waitForTimeout(4_000);
      } catch (err2) {
        console.log(`  [playwright] navigation failed: ${err2}`);
        return;
      }
    }
    const html = await page.content();
    const finalUrl = page.url();
    const jsonLd = countJsonLd(html);
    const links = countJobLinks(html, finalUrl);
    console.log(`  [playwright] ${timedOut ? "(domcontentloaded fallback) " : ""}${html.length} bytes — ${jsonLd} JSON-LD jobs — ${links} job links${finalUrl !== url ? ` — redirected to ${finalUrl}` : ""}`);
  } catch (err) {
    console.log(`  [playwright] ERROR: ${err}`);
  } finally {
    await browser.close();
  }
}

async function main() {
  for (const { name, url } of COMPANIES) {
    console.log(`\n── ${name} ──`);
    console.log(`   ${url.slice(0, 80)}${url.length > 80 ? "…" : ""}`);
    const staticOk = await testStatic(name, url);
    if (!staticOk) {
      await testPlaywright(name, url);
    } else {
      console.log(`  [playwright] skipped — static fetch sufficient`);
    }
  }
  console.log("\nDone.");
  process.exit(0);
}

main().catch(err => { console.error(err); process.exit(1); });
