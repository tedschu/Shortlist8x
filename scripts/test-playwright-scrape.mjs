/**
 * One-off Playwright scrape test — not wired into the app.
 * Run: node scripts/test-playwright-scrape.mjs
 * Delete this file when done.
 */

import { chromium } from "playwright";

const URL = "https://www.rei.jobs/careers-home/jobs?page=1&tags2=Full%20Time&locations=Seattle,Washington,United%20States";

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();

console.log(`Fetching ${URL} ...`);
await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 60_000 });
// Give JS a moment to render job listings
await page.waitForTimeout(5000);

// Try JSON-LD first (same as manual scraper)
const jsonLdJobs = await page.evaluate(() => {
  const scripts = [...document.querySelectorAll('script[type="application/ld+json"]')];
  const jobs = [];
  for (const s of scripts) {
    try {
      const data = JSON.parse(s.textContent);
      const items = Array.isArray(data) ? data : [data];
      for (const item of items) {
        const nodes = item?.["@graph"] ?? [item];
        for (const node of nodes) {
          if (node?.["@type"] === "JobPosting" && node.title) {
            jobs.push({ title: node.title, url: node.url ?? node.sameAs ?? "", via: "json-ld" });
          }
        }
      }
    } catch {}
  }
  return jobs;
});

if (jsonLdJobs.length > 0) {
  console.log(`\nFound ${jsonLdJobs.length} jobs via JSON-LD:`);
  jsonLdJobs.forEach((j) => console.log(`  - ${j.title} (${j.url})`));
} else {
  console.log("\nNo JSON-LD jobs found, falling back to link extraction...");

  // Extract job links from rendered DOM
  const links = await page.evaluate(() => {
    const JOB_PATTERNS = [/\/jobs?\//i, /\/careers?\//i, /\/openings?\//i, /\/positions?\//i, /\/roles?\//i];
    const seen = new Set();
    const results = [];
    for (const a of document.querySelectorAll("a[href]")) {
      const href = a.href;
      if (!href || seen.has(href)) continue;
      if (!JOB_PATTERNS.some((p) => p.test(href))) continue;
      const title = a.textContent.replace(/\s+/g, " ").trim();
      if (!title || title.length < 4 || title.length > 200) continue;
      seen.add(href);
      results.push({ title, url: href, via: "link" });
    }
    return results;
  });

  if (links.length > 0) {
    console.log(`\nFound ${links.length} job links via DOM:`);
    links.slice(0, 20).forEach((j) => console.log(`  - ${j.title}\n    ${j.url}`));
    if (links.length > 20) console.log(`  ... and ${links.length - 20} more`);
  } else {
    console.log("\nNo jobs found via link extraction either.");

    // Dump more page text to find job listing structure
    const bodyText = await page.evaluate(() => document.body.innerText.slice(0, 5000));
    console.log("\nPage text (first 5000 chars):\n", bodyText);
  }
}

await browser.close();
