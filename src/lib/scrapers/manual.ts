import { parse as parseHtml } from "node-html-parser";
import { CATEGORY_KEYWORDS } from "@/lib/constants";
import type { RawJob, ParsedPreferences } from "@/types";

const MAX_PAGES = 5; // max listing pages to follow for pagination

// Minimum static links required to trust static results and skip Playwright.
const MIN_STATIC_LINKS = 5;

/**
 * Generic scraper for companies that don't use Greenhouse, Lever, or Ashby.
 * The slug field holds the full careers page URL.
 *
 * Returns either:
 *  - Full RawJob objects (when JSON-LD structured data is found)
 *  - Stub RawJob objects with descriptionHtml: null (link-extracted, need detail fetch later)
 *
 * Detection order:
 *  1. JSON-LD JobPosting structured data (best — gives title, location, etc.)
 *  2. HTML link extraction across paginated pages → stubs
 *  3. Playwright headless browser (fallback for JavaScript-rendered SPAs) → stubs
 */
export interface ScrapeManualResult {
  jobs: RawJob[];
  warning?: string;
}

export async function scrapeManual(slug: string, _prefs?: ParsedPreferences): Promise<ScrapeManualResult> {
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
      return { jobs: [], warning: "We're still working on full support for this company's job board and couldn't pull jobs this run." };
    }
    finalUrl = res.url || careersUrl;
    html = await res.text();
  } catch (err) {
    console.warn(`[manual] Fetch error for ${careersUrl}:`, err);
    return { jobs: [], warning: "We're still working on full support for this company's job board and couldn't pull jobs this run." };
  }

  // ── 1. Try JSON-LD structured data (returns full jobs, no detail fetch needed) ──
  const fromJsonLd = extractFromJsonLd(html, finalUrl);
  if (fromJsonLd.length > 0) {
    // Detect false positive: single result whose URL matches the search/listing page itself
    if (fromJsonLd.length === 1 && fromJsonLd[0].url === finalUrl) {
      console.warn(`[manual] JSON-LD false positive (search page URL) for ${careersUrl} — falling through`);
    } else {
      console.log(`[manual] ${fromJsonLd.length} jobs via JSON-LD for ${careersUrl}`);
      return { jobs: fromJsonLd };
    }
  }

  // ── 2. HTML link extraction with pagination ──────────────────────────────
  const allLinks: { url: string; title: string }[] = [];
  let currentHtml = html;
  let currentUrl = finalUrl;

  for (let page = 0; page < MAX_PAGES; page++) {
    const links = extractJobLinks(currentHtml, currentUrl);
    for (const link of links) {
      if (!allLinks.some((l) => l.url === link.url)) allLinks.push(link);
    }

    if (page + 1 >= MAX_PAGES) break;

    const nextUrl = extractNextPageUrl(currentHtml, currentUrl);
    if (!nextUrl) break;

    try {
      const res = await fetch(nextUrl, {
        redirect: "follow",
        headers: { "User-Agent": "Mozilla/5.0 (compatible; JobTracker/1.0)" },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) break;
      currentHtml = await res.text();
      currentUrl = res.url || nextUrl;
    } catch {
      break;
    }
  }

  if (allLinks.length >= MIN_STATIC_LINKS) {
    console.log(`[manual] ${allLinks.length} job link stub(s) for ${careersUrl}`);
    return { jobs: linksToStubs(allLinks) };
  }

  // ── 3. Playwright fallback for JavaScript-rendered pages ──────────────────
  console.log(`[manual] ${allLinks.length} static links (< ${MIN_STATIC_LINKS}) for ${careersUrl} — trying headless browser`);
  const pwJobs = await scrapeWithPlaywright(careersUrl);
  if (pwJobs.length > 0) return { jobs: pwJobs };

  if (allLinks.length > 0) {
    // Playwright found nothing but we had a few static links — use them
    console.log(`[manual] Playwright found nothing — falling back to ${allLinks.length} static link(s)`);
    return { jobs: linksToStubs(allLinks) };
  }

  return {
    jobs: [],
    warning: "We're still working on full support for this company's job board and couldn't pull jobs this run.",
  };
}

/**
 * Fetches detail pages for manual stub jobs (those with descriptionHtml: null).
 * Called by the pipeline after title pre-screening to populate descriptions
 * only for jobs that survived the relevance filter.
 */
export async function fetchManualJobDetails(
  jobs: Array<{ id: number; url: string; title: string }>,
): Promise<Array<{ id: number; title: string; descriptionHtml: string | null }>> {
  const results: Array<{ id: number; title: string; descriptionHtml: string | null }> = [];

  for (let i = 0; i < jobs.length; i += 5) {
    const batch = jobs.slice(i, i + 5);
    const fetched = await Promise.allSettled(
      batch.map(async ({ id, url, title: fallbackTitle }) => {
        const pages = await fetchJobPage(url, fallbackTitle);
        const first = pages[0];
        return {
          id,
          title: first?.title ?? fallbackTitle,
          descriptionHtml: first?.descriptionHtml ?? null,
        };
      }),
    );
    for (const result of fetched) {
      if (result.status === "fulfilled") results.push(result.value);
    }
  }

  return results;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function linksToStubs(links: { url: string; title: string }[]): RawJob[] {
  return links.map(({ url, title }) => ({
    externalId: deriveExternalId(url),
    title,
    location: null,
    department: null,
    descriptionHtml: null,
    url,
    postedAt: null,
  }));
}

function isTitleExcluded(title: string, excludedCategories: string[]): boolean {
  const lower = title.toLowerCase();
  for (const category of excludedCategories) {
    const keywords = CATEGORY_KEYWORDS[category] ?? [];
    if (keywords.some((kw) => lower.includes(kw))) return true;
  }
  return false;
}

// ── Playwright fallback ──────────────────────────────────────────────────────

/**
 * Launches a headless browser, navigates to the URL, and returns the fully
 * JS-rendered HTML + final URL. Returns null if Playwright is unavailable.
 * Exported so other modules (e.g. test-slug route) can reuse it.
 */
export async function renderPageWithPlaywright(
  careersUrl: string,
): Promise<{ html: string; finalUrl: string } | null> {
  let chromium: typeof import("playwright").chromium;
  try {
    ({ chromium } = await import("playwright"));
  } catch {
    console.warn("[manual] Playwright not available — skipping headless fallback");
    return null;
  }

  let browser: import("playwright").Browser;
  try {
    browser = await chromium.launch({
      headless: true,
      args: [
        "--disable-dev-shm-usage",
        "--disable-gpu",
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-extensions",
        "--disable-default-apps",
        "--no-first-run",
        "--mute-audio",
      ],
    });
  } catch {
    console.log("[manual] Playwright browser unavailable — skipping headless fallback");
    return null;
  }

  try {
    const page = await browser.newPage();
    await page.setExtraHTTPHeaders({ "User-Agent": "Mozilla/5.0 (compatible; JobTracker/1.0)" });

    try {
      await page.goto(careersUrl, { waitUntil: "networkidle", timeout: 20_000 });
    } catch {
      await page.goto(careersUrl, { waitUntil: "domcontentloaded", timeout: 15_000 });
      await page.waitForTimeout(2_000);
    }

    return { html: await page.content(), finalUrl: page.url() };
  } catch (err) {
    console.warn(`[manual:playwright] Error for ${careersUrl}:`, err);
    return null;
  } finally {
    await browser.close();
  }
}

async function scrapeWithPlaywright(careersUrl: string): Promise<RawJob[]> {
  const rendered = await renderPageWithPlaywright(careersUrl);
  if (!rendered) return [];

  const { html, finalUrl } = rendered;

  // JSON-LD first — returns full jobs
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

  console.log(`[manual:playwright] ${links.length} job link stub(s) for ${careersUrl}`);
  return linksToStubs(links);
}

// ── Fetch a single job detail page ───────────────────────────────────────────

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

    if (followListings) {
      const links = extractJobLinks(html, url);
      if (links.length > 0) {
        console.log(`[manual] ${url} is a listing page — following ${links.length} link(s)`);
        const capped = links.slice(0, 20);
        const nested = await Promise.allSettled(
          capped.map(({ url: u, title: t }) => fetchJobPage(u, t, false)),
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

// ── Pagination ────────────────────────────────────────────────────────────────

function extractNextPageUrl(html: string, currentUrl: string): string | null {
  const root = parseHtml(html);

  // rel="next" on anchor or link tag (most reliable)
  for (const sel of ['a[rel="next"]', 'link[rel="next"]']) {
    const el = root.querySelector(sel);
    if (el) {
      const href = el.getAttribute("href");
      if (href && !href.startsWith("#")) {
        const url = mergeNextUrl(href, currentUrl);
        if (url) return url;
      }
    }
  }

  // aria-label="Next" / "Next page"
  for (const label of ["Next", "Next page"]) {
    const el = root.querySelector(`a[aria-label="${label}"]`);
    if (el) {
      const href = el.getAttribute("href");
      if (href && !href.startsWith("#")) {
        const url = mergeNextUrl(href, currentUrl);
        if (url) return url;
      }
    }
  }

  // Link text patterns: "next", "next page", "›", "»", ">"
  const NEXT_TEXTS = new Set(["next", "next page", "›", "»", ">"]);
  for (const anchor of root.querySelectorAll("a[href]")) {
    const text = anchor.textContent.replace(/\s+/g, " ").trim().toLowerCase();
    if (!NEXT_TEXTS.has(text)) continue;
    const href = anchor.getAttribute("href");
    if (!href || href.startsWith("#") || href.startsWith("mailto:")) continue;
    const url = mergeNextUrl(href, currentUrl);
    if (url) return url;
  }

  return null;
}

/**
 * Resolves a next-page href against the current URL.
 * For query-only hrefs (e.g. "?skip=100"), merges the new params into the
 * current URL so existing filter params (location, department, etc.) are preserved.
 */
function mergeNextUrl(href: string, currentUrl: string): string | null {
  try {
    let resolved: URL;
    if (href.startsWith("?")) {
      resolved = new URL(currentUrl);
      const newParams = new URLSearchParams(href.slice(1));
      for (const [key, val] of newParams) {
        resolved.searchParams.set(key, val);
      }
    } else {
      resolved = new URL(href, currentUrl);
    }
    const url = resolved.toString();
    return url !== currentUrl ? url : null;
  } catch {
    return null;
  }
}

// ── JSON-LD extraction ────────────────────────────────────────────────────────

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

// ── HTML link extraction ──────────────────────────────────────────────────────

// Static file extensions — URLs ending in these are not job postings
const STATIC_EXT_RE = /\.(png|jpe?g|gif|webp|svg|ico|pdf|zip|css|js|woff2?|ttf|eot)(\?.*)?$/i;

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

// Path endings that indicate a listing/navigation page, not an individual job posting.
// When the URL's last path segment is one of these, it's a category or search page.
const LISTING_PATH_ENDINGS = new Set([
  "search", "jobs", "job", "career", "careers", "apply",
  "openings", "positions", "roles", "vacancies",
]);

// Query parameters that indicate a pagination or filter URL, not an individual posting.
const PAGINATION_PARAMS = new Set(["skip", "page", "offset"]);

function extractJobLinks(html: string, baseUrl: string): { url: string; title: string }[] {
  const root = parseHtml(html);
  const base = new URL(baseUrl);
  // Normalize baseUrl the same way we normalize candidate URLs so self-referential
  // links (e.g. /careers/dept/sales/ on the sales dept page) are correctly deduped.
  const normalizedBase = baseUrl.split("#")[0].replace(/\/$/, "");
  const seen = new Set<string>();
  const results: { url: string; title: string }[] = [];

  for (const anchor of root.querySelectorAll("a[href]")) {
    const href = anchor.getAttribute("href");
    if (!href || href.startsWith("#") || href.startsWith("mailto:")) continue;
    if (STATIC_EXT_RE.test(href)) continue;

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

    if (absoluteUrl === normalizedBase || seen.has(absoluteUrl)) continue;
    if (!JOB_LINK_PATTERNS.some((p) => p.test(absoluteUrl))) continue;

    // Skip listing/navigation pages: URLs with pagination params or generic path endings
    try {
      const u = new URL(absoluteUrl);
      if ([...u.searchParams.keys()].some((k) => PAGINATION_PARAMS.has(k.toLowerCase()))) continue;
      const segments = u.pathname.split("/").filter(Boolean);
      const lastSegment = segments[segments.length - 1]?.toLowerCase() ?? "";
      if (LISTING_PATH_ENDINGS.has(lastSegment)) continue;
      // Shallow paths under /jobs/ or /careers/ with no numeric ID are nav pages, not listings
      if (
        segments.length <= 2 &&
        (segments[0] === "jobs" || segments[0] === "job" || segments[0] === "careers" || segments[0] === "career") &&
        !/\d{3,}/.test(lastSegment)
      ) continue;
    } catch {
      continue;
    }

    anchor.querySelectorAll("svg, picture").forEach((el) => el.remove());
    const title = anchor.textContent.replace(/\s+/g, " ").trim();
    if (!title || title.length < 4 || title.length > 200) continue;

    seen.add(absoluteUrl);
    results.push({ url: absoluteUrl, title });
  }

  return results;
}

// ── isLikelyJobPosting ────────────────────────────────────────────────────────

function isLikelyJobPosting(url: string, html: string): boolean {
  try {
    const pathname = new URL(url).pathname;
    if (/\/\d{4,}/.test(pathname)) return true;
  } catch {
    // ignore invalid URL
  }

  const root = parseHtml(html);
  const applyRe = /\bapply\b/i;

  for (const el of root.querySelectorAll("a, button")) {
    if (applyRe.test(el.textContent)) return true;
    const href = el.getAttribute("href") ?? "";
    if (applyRe.test(href)) return true;
  }

  for (const form of root.querySelectorAll("form[action]")) {
    if (applyRe.test(form.getAttribute("action") ?? "")) return true;
  }

  return false;
}

// ── URL helpers ───────────────────────────────────────────────────────────────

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

// Keep isTitleExcluded exported-compatible for any future use
export { isTitleExcluded };
