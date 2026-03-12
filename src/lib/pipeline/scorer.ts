import OpenAI from "openai";
import type { Job } from "@/types";
import type { ParsedPreferences } from "@/types";
import { MAX_DESCRIPTION_CHARS, CLAUDE_BATCH_SIZE } from "@/lib/constants";

const SCORER_MODEL = "gemini-3-flash-preview";

interface ScoredJob {
  jobId: number;
  relevanceScore: number;
  claudeNote: string;
}

export interface ScorerResult {
  scored: ScoredJob[];
  scorerErrors: string[];
  inputTokens: number;
  outputTokens: number;
}

interface ScoreItem {
  id: number;
  score: number;
  note: string;
}

const SYSTEM_PROMPT = `You are a career advisor helping a candidate find roles aligned with where they want to go next. Your job is to score each posting based on how well it matches the candidate's stated target direction — then assess whether their background makes them a credible applicant for that kind of role.

You will be given:
1. The candidate's resume(s) — evidence of what they've done and what skills they've built
2. The candidate's stated preferences (target roles, keywords, seniority, location) — the primary signal for what they're seeking
3. A list of job postings with full descriptions

For each job, output a relevance score from 0 to 10 and a brief note (1-2 sentences max).

## How to evaluate

Step 1 — Anchor on the candidate's target direction. Their stated target roles and keywords define what they're trying to do next — not necessarily what they've always done. Interpret these semantically: "software engineer" signals a technical builder profile; "product manager" signals a cross-functional ownership role; "account executive" signals a quota-carrying sales role. These are meaningfully different even if a resume touches multiple areas.

Step 2 — Score the job's alignment with the target direction first. Does the job title and description match the kind of role the candidate is seeking? A job that closely matches the target roles/keywords starts with a high baseline. A job that doesn't match — even if it matches the resume — starts with a lower baseline. This is the most important factor.

Step 3 — Assess how credibly the candidate can make the case for this role, given their background. Use the resume as evidence of transferable skills, adjacent experience, and relevant signal — not as the primary scoring factor. A candidate pivoting into a new direction should be evaluated on whether their background provides a plausible bridge, not whether it's a perfect historical match.
- Do not award high scores to jobs that match the candidate's past but not their stated direction. A strong resume match to an off-target role is still an off-target role. Cap these at 4-5 with a note explaining the mismatch.
- Semantic precision matters: adjacent roles are related but distinct. Assess how close the job's function is to what the candidate is targeting, not just whether there's keyword overlap.
- Years gaps matter but aren't disqualifying: note them honestly without making them the dominant factor if the direction alignment is strong.
- Multiple resumes signal diverse interests: score against whichever resume profile best supports the target direction.

Step 4 — Write a note that leads with direction fit, then credibility. State clearly if the job is off-target (e.g. "This is an SEO role — outside your stated target direction of product management, so scored low despite your background in the area."). For on-target roles, assess the strength of the candidate's bridge (e.g. "Strong direction fit; technical background bridges well to the eng role requirements, though 2 years short on direct IC experience.").

Scoring guide:
- 9-10: Exceptional. Job closely matches target direction and candidate has strong, credible evidence for the role.
- 7-8: Good. Job matches target direction; minor gaps in experience or a modest career pivot the candidate can make the case for.
- 5-6: Moderate. Partial direction match or meaningful experience gap; worth considering but candidate should go in clear-eyed.
- 3-4: Weak. Job is adjacent to or outside the target direction, or the experience gap is significant.
- 0-2: Off-target. Job does not align with the candidate's stated direction regardless of resume match.

## Learned insights
If a "Learned insights from candidate's past ratings" section is provided below, treat it as high-signal calibration data. These insights reflect what the candidate has already indicated they value or want to avoid. Use them to adjust scores up or down accordingly, and reference them in your note when they are a decisive factor (e.g. "Candidate has previously rated down roles without equity — noting this is likely equity-light.").

Return ONLY valid JSON. No prose, no markdown, no code fences. Output format:
[{"id": 123, "score": 8, "note": "Brief note here."}]`;

function buildUserMessage(
  resumes: { name: string; extractedText: string }[],
  prefs: ParsedPreferences,
  jobs: (Job & { company: { name: string } })[],
): string {
  const lines: string[] = [];

  lines.push("## Candidate Resumes\n");
  for (const resume of resumes) {
    lines.push(`[RESUME: ${resume.name}]`);
    lines.push(resume.extractedText.slice(0, 8000));
    lines.push("");
  }

  lines.push("## Candidate Preferences\n");
  if (prefs.targetRoles.length > 0)
    lines.push(`Target Roles: ${prefs.targetRoles.join(", ")}`);
  if (prefs.seniorityLevels.length > 0)
    lines.push(`Seniority: ${prefs.seniorityLevels.join(", ")}`);
  if (prefs.targetLocations.length > 0)
    lines.push(`Preferred Locations: ${prefs.targetLocations.join(", ")}`);
  if (prefs.keywords.length > 0)
    lines.push(`Keywords: ${prefs.keywords.join(", ")}`);
  if (prefs.salaryMin != null || prefs.salaryMax != null) {
    const fmt = (n: number) => `$${(n / 1000).toFixed(0)}k`;
    if (prefs.salaryMin != null && prefs.salaryMax != null) {
      lines.push(
        `Salary Target: ${fmt(prefs.salaryMin)}–${fmt(prefs.salaryMax)} USD`,
      );
    } else if (prefs.salaryMin != null) {
      lines.push(`Salary Target: ${fmt(prefs.salaryMin)}+ USD`);
    } else if (prefs.salaryMax != null) {
      lines.push(`Salary Target: up to ${fmt(prefs.salaryMax)} USD`);
    }
  }
  lines.push("");

  lines.push("## Job Postings\n");
  for (const job of jobs) {
    lines.push(`--- JOB ---`);
    lines.push(`ID: ${job.id}`);
    lines.push(`Company: ${job.company.name}`);
    lines.push(`Title: ${job.title}`);
    if (job.location) lines.push(`Location: ${job.location}`);
    if (job.department) lines.push(`Department: ${job.department}`);
    const desc = (job.descriptionText ?? job.descriptionHtml ?? "").slice(
      0,
      MAX_DESCRIPTION_CHARS,
    );
    if (desc) lines.push(`Description:\n${desc}`);
    lines.push("");
  }

  return lines.join("\n");
}

/**
 * Walk content from the first `[` and return the slice ending at the matching `]`,
 * respecting nested brackets and quoted strings so trailing model prose doesn't
 * corrupt the extracted JSON.
 */
function extractJsonArray(content: string): string | null {
  const start = content.indexOf("[");
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < content.length; i++) {
    const ch = content[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (ch === "\\" && inString) {
      escape = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === "[" || ch === "{") depth++;
    if (ch === "]" || ch === "}") {
      depth--;
      if (depth === 0) return content.slice(start, i + 1);
    }
  }
  return null;
}

export async function scoreJobs(
  jobs: (Job & { company: { name: string } })[],
  resumes: { name: string; extractedText: string }[],
  prefs: ParsedPreferences,
  learnedInsights?: string | null,
): Promise<ScorerResult> {
  if (jobs.length === 0)
    return { scored: [], scorerErrors: [], inputTokens: 0, outputTokens: 0 };
  const client = new OpenAI({
    apiKey: process.env.GEMINI_API_KEY,
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
    defaultHeaders: { "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
  });

  const scored: ScoredJob[] = [];
  const scorerErrors: string[] = [];
  let inputTokens = 0;
  let outputTokens = 0;

  const systemPrompt = learnedInsights
    ? `${SYSTEM_PROMPT}\n\n## Learned insights from candidate's past ratings\n${learnedInsights}`
    : SYSTEM_PROMPT;

  const validIds = new Set(jobs.map((j) => j.id));

  for (let i = 0; i < jobs.length; i += CLAUDE_BATCH_SIZE) {
    const batch = jobs.slice(i, i + CLAUDE_BATCH_SIZE);
    const batchLabel = `jobs ${i + 1}–${Math.min(i + CLAUDE_BATCH_SIZE, jobs.length)}`;

    let content: string;
    try {
      const response = await client.chat.completions.create({
        model: SCORER_MODEL,
        max_tokens: 8192,
        temperature: 0,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: buildUserMessage(resumes, prefs, batch) },
        ],
      });
      content = response.choices[0]?.message?.content ?? "";
      inputTokens += response.usage?.prompt_tokens ?? 0;
      outputTokens += response.usage?.completion_tokens ?? 0;
    } catch (err) {
      const msg = `Scorer API error for ${batchLabel}: ${String(err)}`;
      console.error(`[scorer] ${msg}`);
      scorerErrors.push(msg);
      continue;
    }

    // Extract the JSON array by bracket-depth matching.
    // Using lastIndexOf("}") / lastIndexOf("]") was fragile — if the model adds
    // trailing prose containing "{...}", jsonEnd could point into that prose
    // instead of the actual end of the array, producing invalid JSON.
    const cleanContent = extractJsonArray(content) ?? content;

    // json_object mode wraps the array — unwrap if needed
    let parsed: ScoreItem[];
    try {
      const raw = JSON.parse(cleanContent);
      parsed = Array.isArray(raw)
        ? raw
        : (raw.jobs ?? raw.results ?? Object.values(raw)[0]);
      if (!Array.isArray(parsed)) throw new Error("Unexpected response shape");
    } catch {
      const msg = `Failed to parse scorer response for ${batchLabel}`;
      console.error(`[scorer] ${msg}:`, content.slice(0, 500));
      scorerErrors.push(msg);
      continue;
    }

    for (const item of parsed) {
      const score = Math.round(item.score);
      if (score < 0 || score > 10 || isNaN(score)) {
        console.warn(
          `[scorer] Out-of-range score ${item.score} for job id ${item.id}`,
        );
        continue;
      }
      if (!validIds.has(item.id)) {
        console.warn(`[scorer] Unknown job id in response: ${item.id}`);
        continue;
      }
      scored.push({
        jobId: item.id,
        relevanceScore: score,
        claudeNote: item.note,
      });
    }
  }

  return { scored, scorerErrors, inputTokens, outputTokens };
}
