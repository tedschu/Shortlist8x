import { NextResponse } from "next/server";

interface DetectResult {
  atsType: string;
  slug: string;
}

function parseAtsFromUrl(rawUrl: string): DetectResult | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const segments = parsed.pathname.split("/").filter(Boolean);

  // Greenhouse standard board hosts — slug is the first path segment
  const GH_BOARD_HOSTS = new Set(["boards.greenhouse.io", "job-boards.greenhouse.io"]);
  if (GH_BOARD_HOSTS.has(host) && segments[0]) {
    return { atsType: "greenhouse", slug: segments[0] };
  }
  // Greenhouse custom company subdomain — slug is the subdomain itself
  // (exclude the known board hostnames handled above)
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

  return null;
}

// Patterns to search for inside HTML when direct URL matching fails.
// Board-host patterns capture the slug from the path; subdomain pattern from the subdomain.
const ATS_HTML_PATTERNS: Array<{ pattern: RegExp; atsType: string }> = [
  { pattern: /https?:\/\/(?:boards|job-boards)\.greenhouse\.io\/([a-zA-Z0-9_-]+)/i, atsType: "greenhouse" },
  { pattern: /https?:\/\/([a-zA-Z0-9_-]+)\.greenhouse\.io\b/i, atsType: "greenhouse" }, // custom subdomain
  { pattern: /https?:\/\/jobs\.lever\.co\/([a-zA-Z0-9_-]+)/i, atsType: "lever" },
  { pattern: /https?:\/\/jobs\.ashbyhq\.com\/([a-zA-Z0-9_-]+)/i, atsType: "ashby" },
  { pattern: /https?:\/\/jobs\.ashby\.com\/([a-zA-Z0-9_-]+)/i, atsType: "ashby" },
];

function findAtsInHtml(html: string): DetectResult | null {
  for (const { pattern, atsType } of ATS_HTML_PATTERNS) {
    const match = html.match(pattern);
    if (!match) continue;

    let slug = match[1];

    // Greenhouse subdomain pattern has the slug in the subdomain, not a capture group
    if (!slug && atsType === "greenhouse") {
      const sub = match[0].match(/https?:\/\/([a-zA-Z0-9_-]+)\.greenhouse\.io/i);
      if (sub) slug = sub[1];
    }

    if (slug) return { atsType, slug };
  }
  return null;
}

// Job aggregators and multi-company boards — not individual company job boards
const BLOCKED_HOSTS = new Set([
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

export async function POST(request: Request) {
  let rawUrl: string;
  try {
    const body = await request.json();
    rawUrl = (body.url ?? "").trim();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (!rawUrl) {
    return NextResponse.json({ error: "url is required" }, { status: 400 });
  }

  // Add protocol if missing so URL parsing works
  if (!rawUrl.startsWith("http://") && !rawUrl.startsWith("https://")) {
    rawUrl = `https://${rawUrl}`;
  }

  // Block job aggregators — this tool tracks individual company job boards, not search engines
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    if (BLOCKED_HOSTS.has(host)) {
      return NextResponse.json(
        {
          error:
            `${host} is a job aggregator, not a company job board. Add individual companies by pasting their careers page URL (e.g. stripe.com/jobs) or their direct Greenhouse, Lever, or Ashby board URL.`,
        },
        { status: 422 }
      );
    }
  } catch {
    // invalid URL — let the parsing below handle it
  }

  // Try matching the URL directly first (fast path — no network needed)
  const direct = parseAtsFromUrl(rawUrl);
  if (direct) return NextResponse.json(direct);

  // Fetch the page, follow redirects, check the final URL and HTML
  let response: Response;
  try {
    response = await fetch(rawUrl, {
      redirect: "follow",
      headers: { "User-Agent": "Mozilla/5.0 JobTracker/1.0" },
      signal: AbortSignal.timeout(10000),
    });
  } catch (err) {
    return NextResponse.json(
      { error: `Could not reach that URL: ${String(err)}` },
      { status: 422 }
    );
  }

  // Check the final URL after redirects
  if (response.url && response.url !== rawUrl) {
    const fromRedirect = parseAtsFromUrl(response.url);
    if (fromRedirect) return NextResponse.json(fromRedirect);
  }

  // Scan the page HTML for known ATS links
  try {
    const html = await response.text();
    const fromHtml = findAtsInHtml(html);
    if (fromHtml) return NextResponse.json(fromHtml);
  } catch {
    // ignore — just fall through to the error below
  }

  // No known ATS found — store as manual. Preserve the full URL including any
  // query params (e.g. ?place=chicago&titles=product) so scraping is pre-filtered.
  return NextResponse.json({
    atsType: "manual",
    slug: rawUrl,
    warning:
      "No supported ATS detected — saved as manual. Query params in your URL (e.g. location or role filters) are preserved and used during scraping.",
  });
}
