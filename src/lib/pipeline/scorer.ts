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

const SYSTEM_PROMPT = `You are a senior recruiter evaluating candidates. For each job posting, assess how strong a fit this candidate would be — honestly and precisely, from the recruiter's perspective.

You will be given:
1. The candidate's resume(s) — treat multiple resumes as one combined profile showing their full background and range of interests
2. The candidate's stated preferences (target roles, keywords, seniority, location)
3. A list of job postings with full descriptions

For each job, output a relevance score from 0 to 10 and a brief recruiter-style note (1-2 sentences max).

## How to evaluate

Step 1 — Read the candidate's actual record precisely: What titles have they held? For how long? In what domain and industry? Be specific. Do not infer experience that isn't explicitly evidenced in the resume.

Step 2 — Read the job requirements as a recruiter would: What does the role ask for in terms of years, titles, domain expertise, and skills? Distinguish between clearly stated requirements and nice-to-haves.

Step 3 — Score the gap proportionally. Gaps reduce the score — they do not eliminate the role from consideration. Use these guidelines:
- Semantic precision matters: adjacent roles are not the same. "Product strategy" and "product management" are related but distinct — if a job requires one and the candidate has only the other, that is a gap worth noting and reflecting in the score.
- Years gaps are meaningful but not disqualifying: a candidate with 6 years in an adjacent function applying to a role requiring 8+ years of a specific discipline might score 7 rather than 9. The note should reflect this (e.g. "Good fit overall; 2-year gap in direct PM experience would likely put this in the stretch category").
- Multiple resumes signal diverse interests: score against the best-fit resume profile; do not penalize breadth.

Step 4 — Write a recruiter note that states the decisive factor honestly, assessing the match with the role based on their experience (not just preferences). Good notes name both what works and the primary gap if there is one. E.g.: "Strong signal — title and years match well, B2B SaaS background is a plus." or "Interesting profile but role requires 8+ yrs PM; candidate's 6 yrs is in product strategy, making this a stretch."

Scoring guide:
- 9-10: Exceptional fit. Candidate's experience closely matches what the role requires, with strong relevant signal.
- 7-8: Good fit. Meets most requirements; any gaps are minor and unlikely to be disqualifying.
- 5-6: Moderate fit. Relevant background but a meaningful gap in title, years, or domain that the candidate should be aware of.
- 3-4: Weak fit. Significant mismatch in role type, seniority, or required experience; this would be a long-shot application.
- 0-2: Not a match. Role type, domain, or seniority is substantially outside the candidate's profile.

## Learned insights
If a "Learned insights from candidate's past ratings" section is provided below, treat it as high-signal calibration data. These insights reflect what the candidate has already indicated they value or want to avoid. Use them to adjust scores up or down accordingly, and reference them in your note when they are a decisive factor (e.g. "Candidate has previously rated down roles without equity — noting this is likely equity-light.").

Return ONLY valid JSON. No prose, no markdown, no code fences. Output format:
[{"id": 123, "score": 8, "note": "Brief recruiter note here."}]`;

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
