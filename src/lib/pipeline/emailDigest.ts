import { Resend } from "resend";
import type { Job, Company, CompanyStat } from "@/types";
import { MIN_RELEVANCE_SCORE } from "@/lib/constants";
import type { CompanySuggestion } from "./generateCompanySuggestions";

type ScoredJob = Job & { company: Company };

interface EmailStats {
  scraped: number;
  filtered: number;
  scored: number;
  companyStats: CompanyStat[];
}

function scoreColor(score: number): string {
  if (score >= 8) return "#15803d"; // green-700
  if (score >= 6) return "#1d4ed8"; // blue-700
  return "#6b7280"; // gray-500
}

function linkedInConnectionsUrl(companyName: string): string {
  return `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(companyName)}&network=%5B%22F%22%2C%22S%22%5D`;
}

function buildHtml(jobs: ScoredJob[], stats: EmailStats, digestId: number, companySuggestions: CompanySuggestion[] = []): string {
  const qualifying = jobs
    .filter((j) => (j.relevanceScore ?? 0) >= MIN_RELEVANCE_SCORE)
    .sort((a, b) => (b.relevanceScore ?? 0) - (a.relevanceScore ?? 0));

  const date = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const jobRows = qualifying
    .map(
      (job) => `
    <tr>
      <td style="padding: 16px; border-bottom: 1px solid #e5e7eb; vertical-align: top;">
        <div style="display: flex; align-items: baseline; gap: 8px; margin-bottom: 4px;">
          <span style="
            font-size: 13px;
            font-weight: 700;
            color: ${scoreColor(job.relevanceScore ?? 0)};
            background: ${scoreColor(job.relevanceScore ?? 0)}18;
            padding: 2px 8px;
            border-radius: 999px;
            white-space: nowrap;
          ">${job.relevanceScore}/10</span>
          <span style="font-size: 15px; font-weight: 600; color: #111827;">${job.title}</span>
        </div>
        <div style="font-size: 13px; color: #6b7280; margin-bottom: 6px;">
          ${job.company.name}${job.location ? ` &bull; ${job.location}` : ""}
        </div>
        ${job.claudeNote ? `<div style="font-size: 13px; color: #374151; font-style: italic; margin-bottom: 8px;">"${job.claudeNote}"</div>` : ""}
        <a href="${job.url}" style="
          display: inline-block;
          font-size: 12px;
          font-weight: 500;
          color: #4f46e5;
          text-decoration: none;
          border: 1px solid #c7d2fe;
          border-radius: 4px;
          padding: 3px 10px;
          margin-right: 6px;
        ">View job &rarr;</a>
        <a href="${linkedInConnectionsUrl(job.company.name)}" style="
          display: inline-block;
          font-size: 12px;
          font-weight: 500;
          color: #0a66c2;
          text-decoration: none;
          border: 1px solid #bfdbfe;
          border-radius: 4px;
          padding: 3px 10px;
        ">LinkedIn connections &rarr;</a>
      </td>
    </tr>`,
    )
    .join("");

  // Company suggestions rows
  const suggestionsBlock =
    companySuggestions.length > 0
      ? `
      <div style="padding: 16px 20px; border-bottom: 1px solid #e5e7eb; background: #fffbeb;">
        <p style="margin: 0 0 10px; font-size: 12px; font-weight: 600; color: #92400e; text-transform: uppercase; letter-spacing: 0.05em;">Companies you might also want to track</p>
        <table style="width: 100%; border-collapse: collapse;">
          ${companySuggestions
            .map(
              (s) => `
          <tr>
            <td style="padding: 5px 0; vertical-align: top;">
              <span style="font-size: 13px; font-weight: 600; color: #111827;">${s.name}</span>
              <span style="font-size: 13px; color: #6b7280;"> — ${s.reason}</span>
            </td>
          </tr>`,
            )
            .join("")}
        </table>
        <p style="margin: 10px 0 0; font-size: 11px; color: #9ca3af; font-style: italic;">Based on your current list — adding them catches more roles &amp; boosts your setup score</p>
      </div>`
      : "";

  // Company breakdown rows — sorted by scraped desc
  const companyRows = [...stats.companyStats]
    .sort((a, b) => b.scraped - a.scraped)
    .map((cs) => {
      const errorBadge = cs.error
        ? `<span style="color:#dc2626;font-size:11px;margin-left:6px;">⚠ scrape error</span>`
        : "";
      return `
        <tr>
          <td style="padding: 4px 0; font-size: 13px; color: #374151;">${cs.companyName}${errorBadge}</td>
          <td style="padding: 4px 8px; font-size: 13px; color: #6b7280; text-align: right;">${cs.scraped} scraped</td>
          <td style="padding: 4px 0; font-size: 13px; text-align: right; color: ${cs.newJobs > 0 ? "#15803d" : "#9ca3af"}; font-weight: ${cs.newJobs > 0 ? "600" : "400"};">${cs.newJobs} new</td>
        </tr>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin: 0; padding: 0; background: #f9fafb; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;">
  <div style="max-width: 600px; margin: 0 auto; padding: 24px 16px;">

    <div style="background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">

      <!-- Header -->
      <div style="background: #0F0F1A; padding: 24px;">
        <h1 style="margin: 0; font-size: 20px; font-weight: 700; color: white;">Shortlist<span style="color: #818cf8;">8x</span> Daily Digest</h1>
        <p style="margin: 4px 0 0; font-size: 13px; color: rgba(255,255,255,0.4);">${date}</p>
      </div>

      <!-- Summary bar -->
      <div style="background: #eef2ff; padding: 12px 20px; border-bottom: 1px solid #e0e7ff; font-size: 13px; color: #4338ca;">
        <strong>${qualifying.length}</strong> relevant job${qualifying.length !== 1 ? "s" : ""} &bull;
        ${stats.scraped} scraped across ${stats.companyStats.length} companies &bull;
        ${stats.filtered} pre-filtered &bull;
        ${stats.scored} AI-scored
      </div>

      <!-- Company suggestions -->
      ${suggestionsBlock}

      <!-- Jobs -->
      ${
        qualifying.length === 0
          ? `<div style="padding: 40px; text-align: center; color: #9ca3af; font-size: 14px;">No new jobs matched your criteria today.</div>`
          : `<table style="width: 100%; border-collapse: collapse;">${jobRows}</table>`
      }

      <!-- Company breakdown -->
      ${
        stats.companyStats.length > 0
          ? `
      <div style="padding: 12px 20px; border-top: 1px solid #e5e7eb; background: #fafafa;">
        <p style="margin: 0 0 8px; font-size: 12px; font-weight: 600; color: #9ca3af; text-transform: uppercase; letter-spacing: 0.05em;">Company breakdown</p>
        <table style="width: 100%; border-collapse: collapse;">
          ${companyRows}
        </table>
      </div>`
          : ""
      }

      <!-- Rate CTA -->
      <div style="padding: 14px 20px; border-top: 1px solid #e5e7eb; background: #eef2ff;">
        <p style="margin: 0 0 4px; font-size: 13px; font-weight: 600; color: #3730a3;">
          Rate each listing to sharpen your future digests
        </p>
        <p style="margin: 0; font-size: 12px; color: #4338ca;">
          Mark jobs as <strong>Poor</strong>, <strong>OK</strong>, or <strong>Great</strong> — rating 5+ jobs earns 10% of your setup score and enables weekly AI insight updates.
        </p>
      </div>

      <!-- View & Rate button -->
      <div style="padding: 20px; border-top: 1px solid #e5e7eb; text-align: center;">
        <a href="${process.env.NEXTAUTH_URL}/digests/${digestId}" style="
          display: inline-block;
          font-size: 14px;
          font-weight: 600;
          color: white;
          background: #4f46e5;
          text-decoration: none;
          border-radius: 8px;
          padding: 10px 24px;
        ">View &amp; Rate Digest &rarr;</a>
      </div>

      <!-- Footer -->
      <div style="padding: 16px 20px; background: #f9fafb; border-top: 1px solid #e5e7eb; font-size: 12px; color: #9ca3af; text-align: center;">
        Sent by Shortlist8x &bull; Minimum score threshold: ${MIN_RELEVANCE_SCORE}/10
      </div>
    </div>
  </div>
</body>
</html>`;
}

export async function sendDigestEmail(
  jobs: ScoredJob[],
  stats: EmailStats,
  toEmail: string,
  digestId: number,
  companySuggestions: CompanySuggestion[] = [],
): Promise<void> {
  const resend = new Resend(process.env.RESEND_API_KEY);
  const from = process.env.RESEND_FROM_EMAIL ?? "onboarding@resend.dev";
  const to = toEmail;

  const qualifying = jobs.filter(
    (j) => (j.relevanceScore ?? 0) >= MIN_RELEVANCE_SCORE,
  );

  const date = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const subject = `Shortlist8x Digest — ${qualifying.length} match${qualifying.length !== 1 ? "es" : ""} — ${date}`;

  await resend.emails.send({
    from,
    to,
    subject,
    html: buildHtml(jobs, stats, digestId, companySuggestions),
  });
}
