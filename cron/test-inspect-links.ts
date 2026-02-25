/**
 * Inspect ALL href links in rendered Vanta and Microsoft pages to understand URL patterns.
 */
import path from "path";
import dotenv from "dotenv";
dotenv.config({ path: path.resolve(__dirname, "../.env.local") });
dotenv.config({ path: path.resolve(__dirname, "../.env") });

import { parse as parseHtml } from "node-html-parser";

const TARGETS = [
  { name: "Vanta",    url: "https://www.vanta.com/company/careers" },
  { name: "Microsoft", url: "https://apply.careers.microsoft.com/careers?start=0&location=chicago+il&pid=1970393556751747&sort_by=distance&filter_distance=160&filter_include_remote=1&filter_profession=software+engineering%2ccustomer+success%2cproduct+management%2cprogram+management%2ctechnical+support%2csales%2cbusiness+operations%2ctechnology+sales%2cdigital+sales+and+solutions" },
  { name: "Paypal",   url: "https://paypal.eightfold.ai/careers" },
];

async function render(url: string) {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setExtraHTTPHeaders({ "User-Agent": "Mozilla/5.0 (compatible; JobTracker/1.0)" });
    try {
      await page.goto(url, { waitUntil: "networkidle", timeout: 25_000 });
    } catch {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15_000 });
      await page.waitForTimeout(5_000);
    }
    return { html: await page.content(), finalUrl: page.url() };
  } finally {
    await browser.close();
  }
}

async function main() {
  for (const { name, url } of TARGETS) {
    console.log(`\n════ ${name} ════`);
    let html: string, finalUrl: string;
    try {
      ({ html, finalUrl } = await render(url));
    } catch (err) {
      console.log(`  render failed: ${err}`);
      continue;
    }

    const root = parseHtml(html);
    const base = new URL(finalUrl);

    // Collect all unique hrefs on same host, grouped by path prefix
    const byPrefix = new Map<string, string[]>();
    const crossHost: string[] = [];

    for (const a of root.querySelectorAll("a[href]")) {
      const href = a.getAttribute("href") ?? "";
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("javascript:")) continue;
      try {
        const abs = new URL(href, base);
        const full = abs.toString().split("#")[0].replace(/\/$/, "");
        if (abs.hostname === base.hostname) {
          const parts = abs.pathname.split("/").filter(Boolean);
          const prefix = "/" + (parts[0] ?? "");
          const arr = byPrefix.get(prefix) ?? [];
          if (!arr.includes(full)) arr.push(full);
          byPrefix.set(prefix, arr);
        } else {
          if (!crossHost.includes(full)) crossHost.push(full);
        }
      } catch {}
    }

    // Print same-host groups
    for (const [prefix, urls] of [...byPrefix.entries()].sort()) {
      console.log(`  ${prefix}  (${urls.length} links)`);
      urls.slice(0, 3).forEach(u => console.log(`    ${u.slice(0, 100)}`));
    }

    // Print cross-host links (truncated)
    if (crossHost.length > 0) {
      console.log(`  [cross-host] ${crossHost.length} links`);
      crossHost.slice(0, 5).forEach(u => console.log(`    ${u.slice(0, 100)}`));
    }
  }
  console.log("\nDone.");
  process.exit(0);
}
main().catch(err => { console.error(err); process.exit(1); });
