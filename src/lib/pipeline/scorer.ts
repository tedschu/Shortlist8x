import OpenAI from "openai";
import type { Job } from "@/types";
import type { ParsedPreferences } from "@/types";
import { MAX_DESCRIPTION_CHARS, CLAUDE_BATCH_SIZE } from "@/lib/constants";

const SCORER_MODEL = "gemini-3.1-pro-preview";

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
1. A Candidate Profile — a pre-synthesized summary of the candidate's background, career direction, per-role credibility assessment, and key preferences. This is the authoritative source of truth. Do not infer, estimate, or extrapolate experience durations or skill levels beyond what is explicitly stated here.
2. A list of job postings with full descriptions.

For each job, output a relevance score from 0 to 10 and a brief note (1-2 sentences max).

## How to evaluate

### Step 1 — Check "Do not match" rules first.
If the candidate profile includes a "Do not match" list, check the job title and description against it before doing anything else. If the role falls into an explicitly excluded category (e.g. "Senior Software Engineer titles in traditional engineering orgs"), score it 0-2 and note the exclusion. Do not override this with direction fit or skills alignment.

### Step 2 — Anchor on the candidate's target direction.
Their stated targeting and career direction define what they're trying to do next. Interpret these semantically: "GTM Engineer" signals a customer-facing technical role; "software engineer" signals a builder profile; "product manager" signals cross-functional ownership. These are meaningfully different even if a resume touches multiple areas. If the profile includes "Strong match signals," use them to boost scores on roles that match those signals.

### Step 3 — Score direction alignment.
Does the job title and description match what the candidate is targeting? A job that closely matches the target direction starts with a high baseline. A job that doesn't match — even if it matches the resume — starts lower. This is the most important factor.

### Step 4 — Evaluate seniority fit explicitly.
When a role specifies a seniority level (Senior, Staff, Lead, Principal, Director, etc.), evaluate whether the candidate's experience justifies that level:
- Count only what the Candidate Profile states. If the profile says 1 year of engineering experience, that is the number. Do not estimate a longer duration from project descriptions or partial signals.
- Assess transferable experience honestly. If the candidate has substantial experience in a function that directly maps to the role's core requirements (e.g. 6 years of GTM experience applying to a Senior GTM Engineer role), that transferable experience can justify the seniority level. Explain the bridge in your note.
- If there is no credible bridge, the seniority mismatch must limit the score. A Senior Software Engineer role requiring 5+ years of IC engineering experience is not a fit for a candidate with 1 year of engineering experience, regardless of direction alignment. Score no higher than 3-4 in these cases.
- Use the profile's per-role credibility verdicts as your anchor. If the profile explicitly states a role type is "not credible" at mid/senior levels, treat that as binding.

### Step 5 — Write a concise note (1-2 sentences).
Lead with direction fit, then seniority, then credibility. Be direct and specific:
- "Do not match" hit: "Senior SWE title falls in the candidate's explicit exclusion list — not a fit regardless of stack alignment."
- Seniority mismatch: "Direction fit is strong but role requires 5+ years IC engineering; profile states 1 year of engineering experience — scored low."
- Good bridge: "Senior GTM Engineer — candidate's 6 years of GTM maps directly to the core function; technical skills strengthen the case."
- On-target: "Strong match for junior-to-mid SWE target; React/TypeScript stack aligns well with candidate's skills."
- Off-target: "This is a data engineering role — outside the candidate's stated direction and requires deep data infra experience not evidenced in the profile."

## Scoring guide
- 9-10: Exceptional. Closely matches target direction, seniority is appropriate, strong credible evidence from the profile.
- 7-8: Good. Matches target direction; minor gaps or a modest stretch the candidate can argue. Seniority is within reach.
- 5-6: Moderate. Partial direction match, meaningful experience gap, or arguable seniority stretch. Worth considering with clear eyes.
- 3-4: Weak. Adjacent to or outside target direction, significant seniority gap, or thin experience bridge.
- 0-2: Off-target or excluded. Does not align with stated direction, falls in the "Do not match" list, or seniority is clearly out of reach.

Return ONLY valid JSON. No prose, no markdown, no code fences. Output format:
[{"id": 123, "score": 8, "note": "Brief note here."}]`;

function buildUserMessage(
  resumes: { name: string; extractedText: string }[],
  prefs: ParsedPreferences,
  jobs: (Job & { company: { name: string } })[],
  candidateProfile?: string | null,
): string {
  const lines: string[] = [];

  if (candidateProfile) {
    lines.push("## Candidate Profile\n");
    lines.push(candidateProfile);
    lines.push("");
  } else {
    // Fallback: raw resume + preferences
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
        lines.push(`Salary Target: ${fmt(prefs.salaryMin)}–${fmt(prefs.salaryMax)} USD`);
      } else if (prefs.salaryMin != null) {
        lines.push(`Salary Target: ${fmt(prefs.salaryMin)}+ USD`);
      } else if (prefs.salaryMax != null) {
        lines.push(`Salary Target: up to ${fmt(prefs.salaryMax)} USD`);
      }
    }
    lines.push("");
  }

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
  candidateProfile?: string | null,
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

  const systemPrompt = SYSTEM_PROMPT;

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
          { role: "user", content: buildUserMessage(resumes, prefs, batch, candidateProfile) },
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
