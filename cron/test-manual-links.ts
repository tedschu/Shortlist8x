/**
 * Shows the actual job links found for each problem company.
 */
import path from "path";
import dotenv from "dotenv";
dotenv.config({ path: path.resolve(__dirname, "../.env.local") });
dotenv.config({ path: path.resolve(__dirname, "../.env") });

import { parse as parseHtml } from "node-html-parser";

const JOB_LINK_PATTERNS = [
  /\/jobs?\//i, /\/jobs?$/i, /\/careers?\//i, /\/openings?\//i,
  /\/positions?\//i, /\/roles?\//i, /\/posting/i, /\/opportunities?\//i,
  /\/vacancies?\//i, /\/job[-_]\d/i, /\/apply\//i,
];

function extractJobLinks(html: string, baseUrl: string) {
  const root = parseHtml(html);
  const base = new URL(baseUrl);
  const seen = new Set<string>();
  const results: { url: string; title: string }[] = [];
  const blocked: { url: string; reason: string }[] = [];

  for (const a of root.querySelectorAll("a[href]")) {
    const href = a.getAttribute("href");
    if (!href || href.startsWith("#") || href.startsWith("mailto:")) continue;
    let abs: string;
    try {
      abs = new URL(href, base).toString().split("#")[0].replace(/\/$/, "");
    } catch { continue; }

    const absHost = (() => { try { return new URL(abs).hostname; } catch { return ""; } })();
    if (absHost !== base.hostname) {
      if (JOB_LINK_PATTERNS.some(p => p.test(abs)) && !seen.has(abs)) {
        blocked.push({ url: abs, reason: `cross-host (${absHost} vs ${base.hostname})` });
        seen.add(abs);
      }
      continue;
    }

    if (seen.has(abs) || abs === baseUrl) continue;
    if (!JOB_LINK_PATTERNS.some(p => p.test(abs))) continue;

    a.querySelectorAll("svg, picture").forEach(el => el.remove());
    const title = a.textContent.replace(/\s+/g, " ").trim();
    seen.add(abs);
    results.push({ url: abs, title: title.slice(0, 80) });
  }

  return { results, blocked };
}

const TARGETS = [
  { name: "Vanta",     url: "https://www.vanta.com/company/careers",           playwright: true },
  { name: "Microsoft", url: "https://apply.careers.microsoft.com/careers?start=0&location=chicago+il&filter_career_discipline=product+management", playwright: true },
  { name: "Toast",     url: "https://careers.toasttab.com/jobs/search?remote=true&department_uids%5b%5d=151a5d94af178a789ef1a79e466fc4b7", playwright: false },
  { name: "Paypal",    url: "https://paypal.eightfold.ai/careers",             playwright: false },
];

async function getRenderedHtml(url: string): Promise<{ html: string; finalUrl: string } | null> {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setExtraHTTPHeaders({ "User-Agent": "Mozilla/5.0 (compatible; JobTracker/1.0)" });
    try {
      await page.goto(url, { waitUntil: "networkidle", timeout: 25_000 });
    } catch {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15_000 });
      await page.waitForTimeout(4_000);
    }
    return { html: await page.content(), finalUrl: page.url() };
  } catch { return null; }
  finally { await browser.close(); }
}

async function main() {
  for (const { name, url, playwright } of TARGETS) {
    console.log(`\n════ ${name} ════`);

    // Static
    const res = await fetch(url, {
      redirect: "follow",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; JobTracker/1.0)" },
      signal: AbortSignal.timeout(15_000),
    }).catch(() => null);

    if (!res?.ok) { console.log("  static fetch failed"); continue; }
    const staticHtml = await res.text();
    const { results: sr, blocked: sb } = extractJobLinks(staticHtml, res.url || url);
    console.log(`  [static]    ${sr.length} matching links, ${sb.length} cross-host blocked`);
    sr.slice(0, 5).forEach(l => console.log(`    ✓ ${l.url.slice(0, 90)}`));
    sb.slice(0, 5).forEach(l => console.log(`    ✗ ${l.url.slice(0, 90)} — ${l.reason}`));

    if (!playwright) continue;

    const rendered = await getRenderedHtml(url);
    if (!rendered) { console.log("  [playwright] failed"); continue; }
    const { results: pr, blocked: pb } = extractJobLinks(rendered.html, rendered.finalUrl);
    console.log(`  [playwright] ${pr.length} matching links, ${pb.length} cross-host blocked`);
    pr.slice(0, 5).forEach(l => console.log(`    ✓ ${l.url.slice(0, 90)}`));
    pb.slice(0, 5).forEach(l => console.log(`    ✗ ${l.url.slice(0, 90)} — ${l.reason}`));
  }
  console.log("\nDone.");
  process.exit(0);
}
main().catch(err => { console.error(err); process.exit(1); });
