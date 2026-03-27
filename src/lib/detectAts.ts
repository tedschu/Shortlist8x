/**
 * Shared ATS detection logic.
 * Used by both the /api/companies/detect route (user-facing) and
 * the /api/admin/redetect-manual route (admin re-detection).
 */

export interface DetectResult {
  atsType: string;
  slug: string;
  warning?: string;
}

export interface DetectError {
  error: string;
}

export function parseAtsFromUrl(rawUrl: string): DetectResult | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const segments = parsed.pathname.split("/").filter(Boolean);

  // Greenhouse standard board hosts — slug is the first path segment.
  // If the URL includes offices[] or departments[] filter params, preserve them
  // in the slug so the scraper can use the offices/departments API to return
  // only the filtered subset of jobs.
  const GH_BOARD_HOSTS = new Set(["boards.greenhouse.io", "job-boards.greenhouse.io"]);
  if (GH_BOARD_HOSTS.has(host) && segments[0]) {
    const boardSlug = segments[0];
    const filterParams = new URLSearchParams();
    for (const [key, value] of parsed.searchParams) {
      if (key === "offices[]" || key === "departments[]") filterParams.append(key, value);
    }
    const slug = filterParams.size > 0 ? `${boardSlug}?${filterParams.toString()}` : boardSlug;
    return { atsType: "greenhouse", slug };
  }
  // Greenhouse custom company subdomain — slug is the subdomain itself
  if (host.endsWith(".greenhouse.io") && !GH_BOARD_HOSTS.has(host)) {
    const slug = host.replace(".greenhouse.io", "");
    if (slug) return { atsType: "greenhouse", slug };
  }

  // Lever: jobs.lever.co/{slug}
  if (host === "jobs.lever.co" && segments[0]) {
    return { atsType: "lever", slug: segments[0] };
  }

  // Ashby: jobs.ashbyhq.com/{slug} or jobs.ashby.com/{slug} or app.ashbyhq.com/{slug}
  if (
    (host === "jobs.ashbyhq.com" ||
      host === "jobs.ashby.com" ||
      host === "app.ashbyhq.com") &&
    segments[0]
  ) {
    return { atsType: "ashby", slug: segments[0] };
  }

  // Workday: {tenant}.wd*.myworkdayjobs.com/{site}
  // Preserve the full URL (including query params like jobFamilyGroup filters) as the slug.
  if (host.endsWith("myworkdayjobs.com") && segments[0]) {
    return { atsType: "workday", slug: rawUrl };
  }

  // Workable: apply.workable.com/{slug}
  if (host === "apply.workable.com" && segments[0]) {
    return { atsType: "workable", slug: segments[0] };
  }

  // Recruitee: {slug}.recruitee.com or career.recruitee.com/companies/{slug}
  if (
    host.endsWith(".recruitee.com") &&
    host !== "career.recruitee.com" &&
    host !== "api.recruitee.com"
  ) {
    const slug = host.replace(".recruitee.com", "");
    if (slug) return { atsType: "recruitee", slug };
  }
  if (host === "career.recruitee.com" && segments[0] === "companies" && segments[1]) {
    return { atsType: "recruitee", slug: segments[1] };
  }

  // Homerun: {slug}.homerun.co — use the full URL as slug since scraping
  // requires Playwright (no public API); the scraper normalises it to a URL.
  const HOMERUN_RESERVED = new Set(["api", "cdn", "app", "help", "developers", "www"]);
  if (host.endsWith(".homerun.co") && !HOMERUN_RESERVED.has(host.split(".")[0])) {
    return { atsType: "homerun", slug: rawUrl };
  }

  // Rippling: ats.rippling.com/{slug}
  if (host === "ats.rippling.com" && segments[0]) {
    return { atsType: "rippling", slug: segments[0] };
  }

  // Teamtailor: {slug}.teamtailor.com
  if (host.endsWith(".teamtailor.com") && host !== "api.teamtailor.com") {
    const slug = host.replace(".teamtailor.com", "");
    if (slug) return { atsType: "teamtailor", slug };
  }

  // SmartRecruiters: careers.smartrecruiters.com/{slug} or jobs.smartrecruiters.com/{slug}
  if (
    (host === "careers.smartrecruiters.com" || host === "jobs.smartrecruiters.com") &&
    segments[0]
  ) {
    return { atsType: "smartrecruiters", slug: segments[0] };
  }

  // BambooHR: {slug}.bamboohr.com
  if (host.endsWith(".bamboohr.com")) {
    const slug = host.replace(".bamboohr.com", "");
    if (slug) return { atsType: "bamboohr", slug };
  }

  // Breezy HR: {slug}.breezy.hr
  if (host.endsWith(".breezy.hr")) {
    const slug = host.replace(".breezy.hr", "");
    if (slug) return { atsType: "breezy", slug };
  }

  // iCIMS: {tenant}.icims.com
  if (host.endsWith(".icims.com")) {
    const slug = host.replace(".icims.com", "");
    if (slug) return { atsType: "icims", slug };
  }

  return null;
}

// Patterns to search for inside HTML when direct URL matching fails.
export const ATS_HTML_PATTERNS: Array<{ pattern: RegExp; atsType: string }> = [
  { pattern: /https?:\/\/(?:boards|job-boards)\.greenhouse\.io\/([a-zA-Z0-9_-]+)/i, atsType: "greenhouse" },
  { pattern: /https?:\/\/([a-zA-Z0-9_-]+)\.greenhouse\.io\b/i, atsType: "greenhouse" },
  { pattern: /https?:\/\/jobs\.lever\.co\/([a-zA-Z0-9_-]+)/i, atsType: "lever" },
  { pattern: /https?:\/\/jobs\.ashbyhq\.com\/([a-zA-Z0-9_-]+)/i, atsType: "ashby" },
  { pattern: /https?:\/\/jobs\.ashby\.com\/([a-zA-Z0-9_-]+)/i, atsType: "ashby" },
  { pattern: /https?:\/\/(?:api\.)?ashbyhq\.com\/posting-api\/job-board\/([a-zA-Z0-9_-]+)/i, atsType: "ashby" },
  { pattern: /https?:\/\/apply\.workable\.com\/([a-zA-Z0-9_-]+)/i, atsType: "workable" },
  { pattern: /https?:\/\/([a-zA-Z0-9_-]+)\.recruitee\.com/i, atsType: "recruitee" },
  { pattern: /https?:\/\/ats\.rippling\.com\/([a-zA-Z0-9_-]+)/i, atsType: "rippling" },
  { pattern: /https?:\/\/([a-zA-Z0-9_-]+)\.teamtailor\.com/i, atsType: "teamtailor" },
  { pattern: /https?:\/\/(?:careers|jobs)\.smartrecruiters\.com\/([a-zA-Z0-9_-]+)/i, atsType: "smartrecruiters" },
  { pattern: /https?:\/\/([a-zA-Z0-9_-]+)\.bamboohr\.com/i, atsType: "bamboohr" },
  { pattern: /https?:\/\/([a-zA-Z0-9_-]+)\.breezy\.hr/i, atsType: "breezy" },
  { pattern: /https?:\/\/([a-zA-Z0-9_-]+)\.icims\.com/i, atsType: "icims" },
];

export function findAtsInHtml(html: string): DetectResult | null {
  for (const { pattern, atsType } of ATS_HTML_PATTERNS) {
    const match = html.match(pattern);
    if (!match) continue;

    let slug = match[1];

    // Greenhouse subdomain pattern has the slug in the subdomain, not capture group 1
    if (!slug && atsType === "greenhouse") {
      const sub = match[0].match(/https?:\/\/([a-zA-Z0-9_-]+)\.greenhouse\.io/i);
      if (sub) slug = sub[1];
    }

    if (slug) return { atsType, slug };
  }
  return null;
}

// Job aggregators and multi-company boards — not individual company job boards
export const BLOCKED_HOSTS = new Set([
  "linkedin.com", "www.linkedin.com",
  "indeed.com", "www.indeed.com",
  "glassdoor.com", "www.glassdoor.com",
  "monster.com", "www.monster.com",
  "ziprecruiter.com", "www.ziprecruiter.com",
  "dice.com", "www.dice.com",
  "careerbuilder.com", "www.careerbuilder.com",
  "simplyhired.com", "www.simplyhired.com",
  "builtin.com", "www.builtin.com",
  "wellfound.com", "www.wellfound.com",
  "angel.co", "www.angel.co",
]);

/**
 * Confirm that an ATS board slug actually exists (returns a valid response).
 * Used to reject false-positive HTML matches (e.g. stale or marketing links).
 * We check board existence only — 0 current jobs is still a valid board.
 * Returns true for ATS types we cannot verify via a fast public API.
 */
export async function verifyAtsSlug(atsType: string, slug: string): Promise<boolean> {
  const signal = AbortSignal.timeout(8_000);
  try {
    if (atsType === "greenhouse") {
      // boards.greenhouse.io/{slug}/jobs returns HTML — use the JSON boards API directly.
      // slug may be "boardSlug?offices[]=ID" — extract board slug before building URL.
      const boardSlug = slug.split("?")[0];
      const res = await fetch(`https://boards-api.greenhouse.io/v1/boards/${boardSlug}/jobs?per_page=1`, {
        headers: { "User-Agent": "JobTracker/1.0" }, signal,
      });
      if (!res.ok) return false;
      const data = await res.json();
      return Array.isArray(data.jobs);
    }
    if (atsType === "lever") {
      const res = await fetch(`https://api.lever.co/v0/postings/${slug}?mode=json`, {
        headers: { "User-Agent": "JobTracker/1.0" }, signal,
      });
      if (!res.ok) return false;
      const data = await res.json();
      return Array.isArray(data);
    }
    if (atsType === "ashby") {
      // Public API: GET /posting-api/job-board/{slug} — no auth required
      const res = await fetch(`https://api.ashbyhq.com/posting-api/job-board/${slug}`, {
        headers: { "User-Agent": "JobTracker/1.0" }, signal,
      });
      if (!res.ok) return false;
      const data = await res.json();
      return Array.isArray(data.jobs);
    }
    if (atsType === "workable") {
      const res = await fetch(`https://apply.workable.com/api/v1/widget/accounts/${slug}`, {
        headers: { "User-Agent": "JobTracker/1.0" }, signal,
      });
      if (!res.ok) return false;
      const data = await res.json();
      return Array.isArray(data.jobs);
    }
    if (atsType === "recruitee") {
      const res = await fetch(`https://api.recruitee.com/c/${slug}/offers`, {
        headers: { "User-Agent": "JobTracker/1.0" }, signal,
      });
      if (!res.ok) return false;
      const data = await res.json();
      return Array.isArray(data.offers);
    }
    if (atsType === "teamtailor") {
      const res = await fetch(`https://${slug}.teamtailor.com/jobs`, {
        headers: { "User-Agent": "Mozilla/5.0 JobTracker/1.0" }, signal,
      });
      if (!res.ok) return false;
      const html = await res.text();
      return /href="\/(?:[a-z]{2}\/)?jobs\/\d+-[a-zA-Z0-9-]+"/.test(html);
    }
    if (atsType === "smartrecruiters") {
      const res = await fetch(
        `https://api.smartrecruiters.com/v1/companies/${slug}/postings?limit=1`,
        { headers: { "User-Agent": "JobTracker/1.0" }, signal },
      );
      if (!res.ok) return false;
      const data = await res.json();
      return Array.isArray(data.content) && data.content.length > 0;
    }
    if (atsType === "bamboohr") {
      const res = await fetch(`https://${slug}.bamboohr.com/careers/list`, {
        headers: { "User-Agent": "JobTracker/1.0" }, signal,
      });
      if (!res.ok) return false;
      const data = await res.json();
      return Array.isArray(data.result) && data.result.length > 0;
    }
    if (atsType === "breezy") {
      const res = await fetch(`https://${slug}.breezy.hr/positions?state=published`, {
        headers: { "User-Agent": "JobTracker/1.0", Accept: "application/json" }, signal,
      });
      if (!res.ok) return false;
      const data = await res.json();
      return Array.isArray(data) && data.length > 0;
    }
    if (atsType === "icims") {
      const res = await fetch(
        `https://${slug}.icims.com/jobs/search?ics=json&iis=Indeed&field_jsch_status=Active&numresults=1`,
        { headers: { "User-Agent": "Mozilla/5.0 (compatible; JobTracker/1.0)" }, signal },
      );
      if (!res.ok) return false;
      const data = await res.json();
      return Array.isArray(data.searchResults);
    }
    // homerun, rippling, phenom, workday: no fast public API — trust the fingerprint
    return true;
  } catch {
    return false;
  }
}

/**
 * Derive slug candidates from a URL's hostname/path for ATS verification guessing.
 * e.g. https://www.vastspace.com/careers → ["vastspace", "vast-space", "vast"]
 */
function deriveSlugCandidates(url: string): string[] {
  try {
    const { hostname, pathname } = new URL(url);
    // Strip common prefixes/suffixes from hostname
    const domain = hostname.replace(/^(?:www|careers|jobs|hire)\./i, "").split(".")[0];
    const candidates = new Set<string>();
    candidates.add(domain.toLowerCase());
    // Also try path segment (e.g. /careers/company-name → "company-name")
    const pathSeg = pathname.split("/").filter(Boolean).find(
      (s) => !["careers", "jobs", "openings", "positions", "hiring"].includes(s.toLowerCase())
    );
    if (pathSeg) candidates.add(pathSeg.toLowerCase());
    // Variants: remove hyphens, remove non-alphanumeric
    for (const c of [...candidates]) {
      candidates.add(c.replace(/-/g, ""));
      candidates.add(c.replace(/[^a-z0-9]/gi, ""));
    }
    return [...candidates].filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * Full ATS detection pipeline: URL parse → redirect follow → HTML scan → manual fallback.
 * Returns DetectResult (always succeeds) or DetectError if the URL is invalid/unreachable.
 */
export async function detectAtsFromUrl(rawUrl: string): Promise<DetectResult | DetectError> {
  // Add protocol if missing
  if (!rawUrl.startsWith("http://") && !rawUrl.startsWith("https://")) {
    rawUrl = `https://${rawUrl}`;
  }

  // Block job aggregators
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    if (BLOCKED_HOSTS.has(host)) {
      return {
        error: `${host} is a job aggregator, not a company job board. Add individual companies by pasting their careers page URL or their direct ATS board URL.`,
      };
    }
  } catch {
    // invalid URL — let parsing below handle it
  }

  // Fast path: direct URL match
  const direct = parseAtsFromUrl(rawUrl);
  if (direct) return direct;

  // Fetch the page, follow redirects, check final URL and HTML
  let response: Response;
  try {
    response = await fetch(rawUrl, {
      redirect: "follow",
      headers: { "User-Agent": "Mozilla/5.0 JobTracker/1.0" },
      signal: AbortSignal.timeout(10000),
    });
  } catch (err) {
    return { error: `Could not reach that URL: ${String(err)}` };
  }

  // Check final URL after redirects
  if (response.url && response.url !== rawUrl) {
    const fromRedirect = parseAtsFromUrl(response.url);
    if (fromRedirect) return fromRedirect;
  }

  // Scan CSP headers for ATS script/frame references — catches custom-domain careers
  // sites that load an ATS widget client-side (e.g. Datadog loads greenhouse.io scripts).
  const csp = response.headers.get("content-security-policy") ?? "";
  if (csp) {
    const cspAts = csp.includes("greenhouse.io") ? "greenhouse"
      : csp.includes("lever.co") ? "lever"
      : csp.includes("ashbyhq.com") || csp.includes("ashby.com") ? "ashby"
      : null;
    if (cspAts) {
      const slugCandidates = deriveSlugCandidates(response.url || rawUrl);
      for (const candidate of slugCandidates) {
        if (await verifyAtsSlug(cspAts, candidate)) {
          return { atsType: cspAts, slug: candidate };
        }
      }
    }
  }

  // Scan HTML for known ATS links
  try {
    const html = await response.text();
    const fromHtml = findAtsInHtml(html);
    if (fromHtml) {
      const valid = await verifyAtsSlug(fromHtml.atsType, fromHtml.slug);
      if (valid) return fromHtml;
    }

    // Homerun: fingerprint by CDN/config references; no slug in HTML so use
    // the final URL (after redirects) as the slug.
    if (/cdn\.homerun\.co|homerunPrivacySettings|homerunI18n/i.test(html)) {
      const finalUrl = response.url || rawUrl;
      return { atsType: "homerun", slug: finalUrl };
    }

    // Phenom People: fingerprint by CDN references or embedded job data structure.
    // Slug is the full search-results URL (with any query params preserved).
    if (/phenompeople\.com|eagerLoadRefineSearch/i.test(html)) {
      const finalUrl = response.url || rawUrl;
      return { atsType: "phenom", slug: finalUrl };
    }

    // Workday custom domain: site embeds links to *.myworkdayjobs.com but is
    // hosted on a company-owned domain (e.g. jobs.comcast.com).
    // Match: https://tenant.wd5.myworkdayjobs.com/en-US/SitePath/login
    // Construct slug as https://tenant.wd5.myworkdayjobs.com/SitePath
    const wdEmbedMatch = html.match(
      /https?:\/\/(([a-zA-Z0-9-]+\.wd\d*\.myworkdayjobs\.com))\/(?:[a-z]{2}[-_][A-Z]{2}\/)?([A-Za-z][A-Za-z0-9_-]+)/
    );
    if (wdEmbedMatch) {
      const wdHost = wdEmbedMatch[1];
      const sitePath = wdEmbedMatch[3];
      const SKIP_PATHS = new Set(["login", "introduceYourself", "createAccount", "myAccount", "signIn", "apply", "home"]);
      if (!SKIP_PATHS.has(sitePath)) {
        return { atsType: "workday", slug: `https://${wdHost}/${sitePath}` };
      }
    }
  } catch {
    // ignore — fall through to manual
  }

  // Last resort: guess ATS slug from the domain name and verify against common platforms.
  // Catches companies like Vast Space where Greenhouse is embedded entirely client-side
  // with no fingerprint in HTML or headers.
  const slugCandidates = deriveSlugCandidates(response?.url || rawUrl);
  const GUESS_TYPES = ["greenhouse", "lever", "ashby"] as const;
  for (const atsType of GUESS_TYPES) {
    for (const candidate of slugCandidates) {
      if (await verifyAtsSlug(atsType, candidate)) {
        return { atsType, slug: candidate };
      }
    }
  }

  // No known ATS found — return as manual
  return {
    atsType: "manual",
    slug: rawUrl,
    warning:
      "No supported ATS detected — saved as manual. Query params in your URL (e.g. location or role filters) are preserved and used during scraping.",
  };
}
