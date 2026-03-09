// Uses the OpenAI-compatible SDK pointed at Google's Gemini endpoint —
// same pattern as scorer.ts. All requests go to Gemini, not OpenAI.
import OpenAI from "openai";
import type { ParsedPreferences } from "@/types";

const PRESCREEN_THRESHOLD = 50;
const PRESCREEN_MODEL = "gemini-3-flash-preview";
const RESUME_EXCERPT_CHARS = 3000;

interface JobStub {
  id: number;
  title: string;
  location: string | null;
  department: string | null;
}

/**
 * Flash Lite title-level pre-screen.
 * If candidates <= 50, returns them as-is (no API call).
 * If > 50, calls Gemini Flash Lite with the candidate's profile and job titles
 * to select the top 50 most relevant — saving full description fetches and
 * Gemini Flash scoring calls for obvious mismatches.
 * Falls back to the first 50 on any error.
 */
export async function prescreenByTitle<T extends JobStub>(
  jobs: T[],
  resumes: Array<{ extractedText: string }>,
  prefs: ParsedPreferences,
): Promise<T[]> {
  if (jobs.length <= PRESCREEN_THRESHOLD) return jobs;

  try {
    const client = new OpenAI({
      apiKey: process.env.GEMINI_API_KEY,
      baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
      defaultHeaders: { "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
    });

    const prefParts: string[] = [];
    if (prefs.targetRoles?.length) prefParts.push(`Target roles: ${prefs.targetRoles.join(", ")}`);
    if (prefs.seniorityLevels?.length) prefParts.push(`Seniority: ${prefs.seniorityLevels.join(", ")}`);
    if (prefs.keywords?.length) prefParts.push(`Keywords: ${prefs.keywords.join(", ")}`);
    if (prefs.targetLocations?.length) prefParts.push(`Locations: ${prefs.targetLocations.join(", ")}`);

    const resumeExcerpt = resumes
      .map((r) => r.extractedText)
      .join("\n\n")
      .slice(0, RESUME_EXCERPT_CHARS);

    const jobList = jobs
      .map((j, i) => {
        const parts = [j.title];
        if (j.location) parts.push(j.location);
        if (j.department) parts.push(j.department);
        return `${i}: ${parts.join(" | ")}`;
      })
      .join("\n");

    const system = `You are a job relevance screener. Select up to ${PRESCREEN_THRESHOLD} job listings most likely relevant to this candidate based on title, location, and department. When in doubt, include rather than exclude — the goal is to eliminate obvious mismatches only, not to be overly restrictive. Return ONLY a JSON array of selected 0-based indices. No prose, no explanation. Example: [0, 3, 7, 12]`;

    const userMessage = [
      "Candidate profile:",
      prefParts.join("\n") || "(no preferences set)",
      resumeExcerpt ? `\nResume:\n${resumeExcerpt}` : "",
      `\nJob listings (${jobs.length} total — index: title | location | department):\n${jobList}`,
    ].join("\n");

    const response = await client.chat.completions.create({
      model: PRESCREEN_MODEL,
      temperature: 0,
      max_tokens: 8192,
      messages: [
        { role: "system", content: system },
        { role: "user", content: userMessage },
      ],
    });

    const raw = response.choices[0]?.message?.content ?? "";
    const start = raw.indexOf("[");
    const end = raw.lastIndexOf("]");
    if (start === -1 || end <= start) throw new Error("No JSON array in response");

    const indices: unknown[] = JSON.parse(raw.slice(start, end + 1));
    const valid = indices.filter(
      (i): i is number =>
        typeof i === "number" && Number.isInteger(i) && i >= 0 && i < jobs.length,
    );
    if (valid.length === 0) throw new Error("No valid indices returned");

    console.log(`[prescreen] raw response indices: ${JSON.stringify(valid)}`);
    console.log(`[prescreen] Flash Lite selected ${valid.length} of ${jobs.length} jobs`);
    return valid.map((i) => jobs[i]);
  } catch (err) {
    console.warn("[prescreen] Title pre-screen failed, falling back to first 50:", err);
    return jobs.slice(0, PRESCREEN_THRESHOLD) as T[];
  }
}
