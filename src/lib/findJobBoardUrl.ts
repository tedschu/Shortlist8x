import Anthropic from "@anthropic-ai/sdk";

const anthropic = new Anthropic();

const SYSTEM = `You are a job search assistant. Find a company's job board URL using web search.

Rules:
1. Always call web_search before answering — never rely on memory or training data.
2. Copy the URL EXACTLY as it appears in the search result, character for character. The slug after the last "/" must match exactly what the search result shows — do not simplify, correct, abbreviate, or reconstruct it. If the result shows /gongio return /gongio. If it shows /gong-io return /gong-io. Never return /gong if the result shows /gongio.
3. Prefer ATS-hosted boards in this order: Greenhouse (boards.greenhouse.io or job-boards.greenhouse.io), Lever (jobs.lever.co), Ashby (jobs.ashbyhq.com), Workable (apply.workable.com), then any other ATS board, then the company's own careers page only as a last resort.
4. Return ONLY the bare URL. No markdown, no explanation, no extra text.
5. If no URL is confirmed in search results, return exactly: null`;

/** Check that a URL actually resolves before saving it. */
async function isUrlReachable(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: "HEAD",
      signal: AbortSignal.timeout(6_000),
      redirect: "follow",
    });
    // 405 = HEAD not allowed but the resource exists
    return res.ok || res.status === 405;
  } catch {
    return false;
  }
}

/**
 * Use Claude with web_search to find a company's ATS job board URL.
 * Returns null if no reachable URL is found.
 */
export async function findJobBoardUrl(companyName: string): Promise<string | null> {
  try {
    const messages: Anthropic.Messages.MessageParam[] = [
      {
        role: "user",
        content:
          `Find the job board URL for "${companyName}". ` +
          `Search for "${companyName} jobs greenhouse" or "${companyName} jobs lever" or "${companyName} careers". ` +
          `Copy the exact URL character-for-character from the search result — the slug after the last "/" must match exactly what the result shows, not what you would expect it to be.`,
      },
    ];

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const webSearchTool = { type: "web_search_20260209", name: "web_search", max_uses: 3, allowed_callers: ["direct"] } as any;

    const response = await anthropic.messages.create({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 512,
      tools: [webSearchTool],
      system: SYSTEM,
      messages,
    });

    // web_search_20260209 is fully server-executed — returns end_turn directly, no tool loop needed
    const text = response.content
      .filter((b) => b.type === "text")
      .map((b) => (b as Anthropic.Messages.TextBlock).text)
      .join("")
      .trim();

    if (!text || text.toLowerCase() === "null") return null;

    // Strip any accidental markdown link syntax [text](url) → url
    const stripped = text.replace(/\[[^\]]*\]\(([^)]+)\)/g, "$1");
    const match = stripped.match(/https?:\/\/[^\s"'<>\[\]()]+/);
    const url = match ? match[0] : null;
    if (!url) return null;

    // Validate the URL resolves before returning — don't save broken links
    const reachable = await isUrlReachable(url);
    if (!reachable) {
      console.warn(`[findJobBoardUrl] URL not reachable for "${companyName}": ${url}`);
      return null;
    }

    return url;
  } catch (err) {
    console.error(`[findJobBoardUrl] Error for "${companyName}":`, err);
    return null;
  }
}
