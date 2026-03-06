import Anthropic from "@anthropic-ai/sdk";
import { parse as parseHtml } from "node-html-parser";
import { CATEGORY_KEYWORDS } from "@/lib/constants";
import type { RawJob, ParsedPreferences } from "@/types";

// Only run Claude pre-screening when filtered link count exceeds this threshold.
// Below this, just fetch all of them — the overhead isn't worth it.
const PRESCREEN_THRESHOLD = 50;
const FETCH_CAP = 50; // max pages to fetch after pre-screening

// Minimum static links required to trust static results and skip Playwright.
// Pages that return only a handful of links (e.g. nav links) should still
// be tried with Playwright which may render many more job-specific links.
const MIN_STATIC_LINKS = 5;

/**
 * Generic scraper for companies that don't use Greenhouse, Lever, or Ashby.
 * The slug field holds the full careers page URL.
 *
 * Detection order:
 *  1. JSON-LD JobPosting structured data (best — gives title, location, etc.)
 *  2. HTML link extraction → keyword filter → Claude pre-screen → page fetch
 *  3. Playwright headless browser (fallback for JavaScript-rendered SPAs)
 */
export async function scrapeManual(slug: string, prefs?: ParsedPreferences): Promise<RawJob[]> {
  const careersUrl = slug.startsWith("http") ? slug : `https://${slug}`;

  let html: string;
  let finalUrl = careersUrl;
  try {
    const res = await fetch(careersUrl, {
      redirect: "follow",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; JobTracker/1.0)" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      console.warn(`[manual] HTTP ${res.status} for ${careersUrl}`);
      return [];
    }
    finalUrl = res.url || careersUrl;
    html = await res.text();
  } catch (err) {
    console.warn(`[manual] Fetch error for ${careersUrl}:`, err);
    return [];
  }

  // ── 1. Try JSON-LD structured data ──────────────────────────────────────
  const fromJsonLd = extractFromJsonLd(html, finalUrl);
  if (fromJsonLd.length > 0) {
    console.log(`[manual] ${fromJsonLd.length} jobs via JSON-LD for ${careersUrl}`);
    return fromJsonLd;
  }

  // ── 2. HTML link extraction → filter → pre-screen → fetch ───────────────
  const links = extractJobLinks(html, finalUrl);
  if (links.length >= MIN_STATIC_LINKS) {
    const toFetch = await selectLinks(links, prefs, "[manual]");
    return fetchPages(toFetch);
  }

  // ── 3. Playwright fallback for JavaScript-rendered pages ─────────────────
  // Also triggers when static finds fewer than MIN_STATIC_LINKS (likely just nav links).
  console.log(`[manual] ${links.length} static links (< ${MIN_STATIC_LINKS}) for ${careersUrl} — trying headless browser`);
  const pwJobs = await scrapeWithPlaywright(careersUrl, prefs);
  if (pwJobs.length > 0 || links.length === 0) return pwJobs;

  // Playwright found nothing but we had a few static links — use them as fallback
  console.log(`[manual] Playwright found nothing — falling back to ${links.length} static link(s)`);
  const toFetch = await selectLinks(links, prefs, "[manual:static-fallback]");
  return fetchPages(toFetch);
}

// ── Link selection: keyword filter + optional Claude pre-screen ──────────────

async function selectLinks(
  links: { url: string; title: string }[],
  prefs: ParsedPreferences | undefined,
  logPrefix: string
): Promise<{ url: string; title: string }[]> {
  // Step 1: fast keyword exclusion on title
  const excluded = prefs?.excludedCategories ?? [];
  const filtered = links.filter(({ title }) => !isTitleExcluded(title, excluded));
  const dropped = links.length - filtered.length;
  if (dropped > 0) {
    console.log(`${logPrefix} ${links.length} links found, ${dropped} excluded by category`);
  }

  // Step 2: if within threshold, just return all without a Claude call
  if (filtered.length <= PRESCREEN_THRESHOLD) {
    console.log(`${logPrefix} ${filtered.length} links after filtering — fetching all`);
    return filtered;
  }

  // Step 3: Claude pre-screen to intelligently pick the best FETCH_CAP links
  console.log(`${logPrefix} ${filtered.length} links after filtering — pre-screening with Claude`);
  const selected = await prescreenLinks(filtered, prefs, logPrefix);
  console.log(`${logPrefix} Pre-screen selected ${selected.length} of ${filtered.length} links to fetch`);
  return selected;
}

async function prescreenLinks(
  links: { url: string; title: string }[],
  prefs: ParsedPreferences | undefined,
  logPrefix: string
): Promise<{ url: string; title: string }[]> {
  try {
    const client = new Anthropic();

    const prefParts: string[] = [];
    if (prefs?.targetRoles?.length) prefParts.push(`Target roles: ${prefs.targetRoles.join(", ")}`);
    if (prefs?.seniorityLevels?.length) prefParts.push(`Seniority: ${prefs.seniorityLevels.join(", ")}`);
    if (prefs?.keywords?.length) prefParts.push(`Keywords: ${prefs.keywords.join(", ")}`);
    if (prefs?.targetLocations?.length) prefParts.push(`Locations: ${prefs.targetLocations.join(", ")}`);
    if (prefs?.excludedCategories?.length) prefParts.push(`Excluded: ${prefs.excludedCategories.join(", ")}`);

    const titleList = links.map((l, i) => `${i}: ${l.title}`).join("\n");

    const system = `You are pre-screening job listing titles to decide which ones to investigate in detail.

First, assess whether the titles are actual descriptive job titles (e.g. "Senior Product Manager", "Software Engineer II") or generic/uninformative link text (e.g. "Apply Now", "View Job", "Open Role", "Position 1").

Return ONLY valid JSON — no prose, no markdown:
- If titles ARE descriptive enough to select from:
  {"quality": "good", "selected": [array of up to ${FETCH_CAP} indices, ranked by relevance to the candidate's preferences]}
- If titles are too generic to make a meaningful selection:
  {"quality": "poor", "selected": null}

When selecting, prefer titles that match target roles, seniority, and keywords. Exclude anything clearly in excluded categories.`;

    const response = await client.messages.create({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 1024,
      temperature: 0,
      system,
      messages: [{
        role: "user",
        content: `Candidate preferences:\n${prefParts.join("\n") || "(none set)"}\n\nJob link titles (${links.length} total):\n${titleList}`,
      }],
    });

    const raw = response.content[0].type === "text" ? response.content[0].text : "";
    // Extract just the JSON object, ignoring any surrounding prose or code fences
    const jsonStart = raw.search(/[{\[]/);
    const jsonEnd = Math.max(raw.lastIndexOf("}"), raw.lastIndexOf("]"));
    if (jsonStart === -1 || jsonEnd <= jsonStart) throw new Error("No JSON found in response");
    const parsed = JSON.parse(raw.slice(jsonStart, jsonEnd + 1));

    if (parsed.quality === "good" && Array.isArray(parsed.selected)) {
      const validIndices: number[] = parsed.selected.filter(
        (i: unknown) => typeof i === "number" && Number.isInteger(i) && i >= 0 && i < links.length
      );
      return validIndices.map((i) => links[i]);
    }

    // poor quality titles — fall back to keyword-filtered first FETCH_CAP
    console.log(`${logPrefix} Title quality poor — falling back to first ${FETCH_CAP} keyword-filtered links`);
    return links.slice(0, FETCH_CAP);
  } catch (err) {
    console.warn(`${logPrefix} Pre-screen failed, falling back to first ${FETCH_CAP} links:`, err);
    return links.slice(0, FETCH_CAP);
  }
}

// ── Playwright fallback ──────────────────────────────────────────────────────

async function scrapeWithPlaywright(careersUrl: string, prefs?: ParsedPreferences): Promise<RawJob[]> {
  let chromium: typeof import("playwright").chromium;
  try {
    ({ chromium } = await import("playwright"));
  } catch {
    console.warn("[manual] Playwright not available — skipping headless fallback");
    return [];
  }

  let browser: import("playwright").Browser;
  try {
    browser = await chromium.launch({
      headless: true,
      args: [
        "--disable-dev-shm-usage",   // critical in Docker: avoids /dev/shm exhaustion
        "--disable-gpu",              // no GPU in containers
        "--no-sandbox",               // required in many container environments
        "--disable-setuid-sandbox",
        "--disable-extensions",
        "--disable-default-apps",
        "--no-first-run",
        "--mute-audio",
      ],
    });
  } catch {
    console.log("[manual] Playwright browser unavailable — skipping headless fallback");
    return [];
  }
  try {
    const page = await browser.newPage();
    await page.setExtraHTTPHeaders({ "User-Agent": "Mozilla/5.0 (compatible; JobTracker/1.0)" });

    try {
      await page.goto(careersUrl, { waitUntil: "networkidle", timeout: 20_000 });
    } catch {
      // networkidle can time out on pages with continuous polling; fall back to domcontentloaded
      await page.goto(careersUrl, { waitUntil: "domcontentloaded", timeout: 15_000 });
      await page.waitForTimeout(2_000); // allow JS rendering to settle
    }

    const html = await page.content();
    const finalUrl = page.url();

    // Reuse the same extraction pipeline on the fully-rendered HTML
    const fromJsonLd = extractFromJsonLd(html, finalUrl);
    if (fromJsonLd.length > 0) {
      console.log(`[manual:playwright] ${fromJsonLd.length} jobs via JSON-LD for ${careersUrl}`);
      return fromJsonLd;
    }

    const links = extractJobLinks(html, finalUrl);
    if (links.length === 0) {
      console.warn(`[manual:playwright] No job links found for ${careersUrl} even after rendering`);
      return [];
    }

    const toFetch = await selectLinks(links, prefs, "[manual:playwright]");
    return fetchPages(toFetch);
  } catch (err) {
    console.warn(`[manual:playwright] Error for ${careersUrl}:`, err);
    return [];
  } finally {
    await browser.close();
  }
}

// ── Fetch job pages ──────────────────────────────────────────────────────────

async function fetchPages(links: { url: string; title: string }[]): Promise<RawJob[]> {
  const jobs: RawJob[] = [];
  for (let i = 0; i < links.length; i += 5) {
    const batch = links.slice(i, i + 5);
    const fetched = await Promise.allSettled(
      batch.map(({ url, title }) => fetchJobPage(url, title))
    );
    for (const result of fetched) {
      if (result.status === "fulfilled") {
        jobs.push(...result.value);
      }
    }
  }
  return jobs;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function isTitleExcluded(title: string, excludedCategories: string[]): boolean {
  const lower = title.toLowerCase();
  for (const category of excludedCategories) {
    const keywords = CATEGORY_KEYWORDS[category] ?? [];
    if (keywords.some((kw) => lower.includes(kw))) return true;
  }
  return false;
}

// ── JSON-LD extraction ───────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function extractFromJsonLd(html: string, baseUrl: string): RawJob[] {
  const jobs: RawJob[] = [];
  const scriptPattern = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;

  let match: RegExpExecArray | null;
  while ((match = scriptPattern.exec(html)) !== null) {
    let data: unknown;
    try {
      data = JSON.parse(match[1]);
    } catch {
      continue;
    }

    const items = Array.isArray(data) ? data : [data];
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const obj = item as Record<string, any>;

      // Handle @graph arrays (common in schema.org markup)
      if (obj["@graph"] && Array.isArray(obj["@graph"])) {
        for (const node of obj["@graph"]) {
          const job = parseJobPosting(node, baseUrl);
          if (job) jobs.push(job);
        }
        continue;
      }

      const job = parseJobPosting(obj, baseUrl);
      if (job) jobs.push(job);
    }
  }

  return jobs;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function parseJobPosting(obj: Record<string, any>, baseUrl: string): RawJob | null {
  if (obj["@type"] !== "JobPosting") return null;

  const title: string = obj.title ?? obj.name ?? "";
  if (!title) return null;

  const rawUrl: string = obj.url ?? obj.sameAs ?? "";
  const url = rawUrl ? resolveUrl(rawUrl, baseUrl) : baseUrl;

  const externalId = deriveExternalId(url);

  let location: string | null = null;
  const loc = obj.jobLocation;
  if (loc) {
    const first = Array.isArray(loc) ? loc[0] : loc;
    const addr = first?.address;
    if (addr) {
      location = [addr.addressLocality, addr.addressRegion, addr.addressCountry]
        .filter(Boolean)
        .join(", ") || null;
    }
  }

  const department: string | null =
    obj.occupationalCategory ?? obj.department ?? obj.employmentType ?? null;

  const descriptionHtml: string | null = obj.description ?? null;

  let postedAt: Date | null = null;
  if (obj.datePosted) {
    const d = new Date(obj.datePosted);
    if (!isNaN(d.getTime())) postedAt = d;
  }

  return { externalId, title, location, department, descriptionHtml, url, postedAt };
}

// ── HTML link extraction ─────────────────────────────────────────────────────

const JOB_LINK_PATTERNS = [
  /\/jobs?\//i,
  /\/jobs?$/i,
  /\/careers?\//i,
  /\/openings?\//i,
  /\/positions?\//i,
  /\/roles?\//i,
  /\/posting/i,
  /\/opportunities?\//i,
  /\/vacancies?\//i,
  /\/job[-_]\d/i,
  /\/apply\//i,
];

function extractJobLinks(html: string, baseUrl: string): { url: string; title: string }[] {
  const root = parseHtml(html);
  const base = new URL(baseUrl);
  const seen = new Set<string>();
  const results: { url: string; title: string }[] = [];

  for (const anchor of root.querySelectorAll("a[href]")) {
    const href = anchor.getAttribute("href");
    if (!href || href.startsWith("#") || href.startsWith("mailto:")) continue;

    let absoluteUrl: string;
    try {
      absoluteUrl = new URL(href, base).toString();
      absoluteUrl = absoluteUrl.split("#")[0].replace(/\/$/, "");
    } catch {
      continue;
    }

    try {
      if (new URL(absoluteUrl).hostname !== base.hostname) continue;
    } catch {
      continue;
    }

    if (absoluteUrl === baseUrl || seen.has(absoluteUrl)) continue;
    if (!JOB_LINK_PATTERNS.some((p) => p.test(absoluteUrl))) continue;

    // Strip SVG/picture elements before reading text — SVG <title> elements
    // (e.g. "Stripe logo") pollute textContent and produce garbage link titles.
    anchor.querySelectorAll("svg, picture").forEach((el) => el.remove());
    const title = anchor.textContent.replace(/\s+/g, " ").trim();
    if (!title || title.length < 4 || title.length > 200) continue;

    seen.add(absoluteUrl);
    results.push({ url: absoluteUrl, title });
  }

  return results;
}

/**
 * Fetches a candidate URL and returns job(s) from it.
 * - If it looks like an individual posting → returns [job]
 * - If it looks like a listing/category page → extracts links and fetches those
 *   (one level deep only, controlled by `followListings`)
 * - If neither → returns []
 */
async function fetchJobPage(
  url: string,
  fallbackTitle: string,
  followListings = true,
): Promise<RawJob[]> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; JobTracker/1.0)" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return [];
    const html = await res.text();

    // JSON-LD first — works on both individual postings and listing pages
    const fromJsonLd = extractFromJsonLd(html, url);
    if (fromJsonLd.length > 0) return fromJsonLd;

    if (isLikelyJobPosting(url, html)) {
      // Individual posting — extract title and return
      const root = parseHtml(html);
      const h1El = root.querySelector("h1");
      if (h1El) h1El.querySelectorAll("svg, picture").forEach((el) => el.remove());
      const h1Text = h1El?.textContent.replace(/\s+/g, " ").trim() ?? "";
      const rawPageTitle = root.querySelector("title")?.textContent.replace(/\s+/g, " ").trim() ?? "";
      const pageTitle = rawPageTitle.split(/\s+[|–—\-]\s+/)[0].trim();
      const title = (h1Text.length > 4 ? h1Text : null) ?? (pageTitle.length > 4 ? pageTitle : null) ?? fallbackTitle;

      return [{
        externalId: deriveExternalId(url),
        title,
        location: null,
        department: null,
        descriptionHtml: html.slice(0, 50_000),
        url,
        postedAt: null,
      }];
    }

    // Not an individual posting — if allowed, treat as a listing page and
    // follow the job links found on it (capped, no further recursion).
    if (followListings) {
      const links = extractJobLinks(html, url);
      if (links.length > 0) {
        console.log(`[manual] ${url} is a listing page — following ${links.length} link(s)`);
        const capped = links.slice(0, 20);
        const nested = await Promise.allSettled(
          capped.map(({ url: u, title: t }) => fetchJobPage(u, t, false))
        );
        return nested.flatMap((r) => r.status === "fulfilled" ? r.value : []);
      }
    }

    console.log(`[manual] Skipping non-posting page: ${url}`);
    return [];
  } catch {
    return [];
  }
}

/**
 * Returns true if the URL/page looks like an individual job posting.
 * Uses two heuristics (OR logic — either is sufficient):
 *   1. URL contains a numeric job ID (≥4 consecutive digits in a path segment)
 *   2. Page contains an "Apply" button or link
 */
function isLikelyJobPosting(url: string, html: string): boolean {
  // Heuristic 1: numeric ID in URL path (e.g. /jobs/4006178004, /roles/98765-eng)
  try {
    const pathname = new URL(url).pathname;
    if (/\/\d{4,}/.test(pathname)) return true;
  } catch {
    // ignore invalid URL
  }

  // Heuristic 2: page has an apply button or link
  const root = parseHtml(html);
  const applyRe = /\bapply\b/i;

  for (const el of root.querySelectorAll("a, button")) {
    if (applyRe.test(el.textContent)) return true;
    const href = el.getAttribute("href") ?? "";
    if (applyRe.test(href)) return true;
  }

  // Also catch forms that submit to an apply endpoint
  for (const form of root.querySelectorAll("form[action]")) {
    if (applyRe.test(form.getAttribute("action") ?? "")) return true;
  }

  return false;
}

function resolveUrl(href: string, base: string): string {
  try {
    return new URL(href, base).href;
  } catch {
    return href;
  }
}

function deriveExternalId(url: string): string {
  try {
    const u = new URL(url);
    const segments = u.pathname.split("/").filter(Boolean);
    return segments[segments.length - 1] || u.pathname || url;
  } catch {
    return url;
  }
}
