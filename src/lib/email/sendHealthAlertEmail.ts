import { Resend } from "resend";
import type { HealthAgentReport, CompanyInvestigationResult } from "@/lib/agents/scraperHealthAgent";

const ATS_LABELS: Record<string, string> = {
  greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby",
  workday: "Workday", workable: "Workable", recruitee: "Recruitee",
  homerun: "Homerun", rippling: "Rippling", phenom: "Phenom",
  teamtailor: "Teamtailor", smartrecruiters: "SmartRecruiters",
  bamboohr: "BambooHR", breezy: "Breezy HR", icims: "iCIMS", manual: "Manual",
};

const ACTION_CONFIG: Record<
  CompanyInvestigationResult["action"],
  { label: string; color: string; bg: string }
> = {
  updated:     { label: "Auto-fixed",    color: "#15803d", bg: "#f0fdf4" },
  no_change:   { label: "Needs review",  color: "#92400e", bg: "#fffbeb" },
  empty_board: { label: "Empty board",   color: "#374151", bg: "#f9fafb" },
  unknown:     { label: "Unknown",       color: "#6b7280", bg: "#f9fafb" },
};

function renderRow(c: CompanyInvestigationResult): string {
  const cfg = ACTION_CONFIG[c.action];
  const atsLabel = ATS_LABELS[c.atsType] ?? c.atsType;
  const newAts = c.newAtsType ? ATS_LABELS[c.newAtsType] ?? c.newAtsType : null;

  return `
  <tr style="background:${cfg.bg};">
    <td style="padding:12px 14px;border-bottom:1px solid #e5e7eb;">
      <div style="font-size:13px;font-weight:600;color:#111827;">${c.name}</div>
      <div style="font-size:11px;color:#9ca3af;font-family:monospace;margin-top:2px;word-break:break-all;">${
        c.slug.length > 70 ? c.slug.slice(0, 70) + "…" : c.slug
      }</div>
    </td>
    <td style="padding:12px 14px;border-bottom:1px solid #e5e7eb;white-space:nowrap;font-size:12px;color:#6b7280;">
      ${atsLabel}${newAts && newAts !== atsLabel ? ` → <strong style="color:#111827;">${newAts}</strong>` : ""}
    </td>
    <td style="padding:12px 14px;border-bottom:1px solid #e5e7eb;text-align:center;white-space:nowrap;">
      <span style="display:inline-block;background:${c.consecutiveZeroRuns >= 5 ? "#fee2e2" : "#fef3c7"};color:${
        c.consecutiveZeroRuns >= 5 ? "#991b1b" : "#92400e"
      };font-size:11px;font-weight:700;padding:2px 8px;border-radius:9999px;">${c.consecutiveZeroRuns}</span>
    </td>
    <td style="padding:12px 14px;border-bottom:1px solid #e5e7eb;text-align:center;font-size:12px;color:#6b7280;">${c.userCount}</td>
    <td style="padding:12px 14px;border-bottom:1px solid #e5e7eb;white-space:nowrap;">
      <span style="display:inline-block;background:transparent;border:1px solid ${cfg.color};color:${cfg.color};font-size:11px;font-weight:600;padding:2px 8px;border-radius:9999px;">${cfg.label}</span>
    </td>
    <td style="padding:12px 14px;border-bottom:1px solid #e5e7eb;font-size:12px;color:#6b7280;max-width:220px;">${c.reasoning}</td>
  </tr>`;
}

export async function sendHealthAlertEmail(report: HealthAgentReport) {
  if (report.companies.length === 0) return;

  const resend = new Resend(process.env.RESEND_API_KEY);
  const from = process.env.RESEND_FROM_EMAIL ?? "onboarding@resend.dev";
  const to = process.env.DIGEST_TO_EMAIL;
  if (!to) {
    console.warn("[health-alert] DIGEST_TO_EMAIL not set, skipping email");
    return;
  }

  const fixed = report.companies.filter((c) => c.action === "updated");
  const needsReview = report.companies.filter((c) => c.action === "no_change" || c.action === "unknown");
  const emptyOrOther = report.companies.filter((c) => c.action === "empty_board");

  const summaryChips = [
    fixed.length > 0
      ? `<span style="display:inline-block;background:#dcfce7;color:#15803d;font-size:12px;font-weight:600;padding:4px 12px;border-radius:9999px;margin-right:8px;">${fixed.length} auto-fixed</span>`
      : "",
    needsReview.length > 0
      ? `<span style="display:inline-block;background:#fef3c7;color:#92400e;font-size:12px;font-weight:600;padding:4px 12px;border-radius:9999px;margin-right:8px;">${needsReview.length} need review</span>`
      : "",
    emptyOrOther.length > 0
      ? `<span style="display:inline-block;background:#f3f4f6;color:#374151;font-size:12px;font-weight:600;padding:4px 12px;border-radius:9999px;margin-right:8px;">${emptyOrOther.length} empty board</span>`
      : "",
  ]
    .filter(Boolean)
    .join("");

  const rows = report.companies.map(renderRow).join("");

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:40px 16px;">
    <tr><td align="center">
      <table width="100%" cellpadding="0" cellspacing="0" style="max-width:740px;">

        <!-- Header -->
        <tr>
          <td style="background:#0F0F1A;border-radius:8px 8px 0 0;padding:24px 32px;">
            <p style="margin:0;font-size:22px;font-weight:700;color:#fff;letter-spacing:-0.5px;">
              Shortlist<span style="color:#818cf8;">8x</span>
            </p>
            <p style="margin:6px 0 0;font-size:13px;color:#9ca3af;">
              Daily scraper health report · ${report.checkedAt.toLocaleDateString("en-US", {
                weekday: "long", month: "long", day: "numeric",
              })}
            </p>
          </td>
        </tr>

        <!-- Body -->
        <tr>
          <td style="background:#fff;padding:32px;border-radius:0 0 8px 8px;border:1px solid #e5e7eb;border-top:none;">

            <p style="margin:0 0 8px;font-size:16px;color:#111827;font-weight:600;">
              ${report.companies.length} company scraper${report.companies.length === 1 ? "" : "s"} flagged
            </p>
            <p style="margin:0 0 20px;font-size:13px;color:#6b7280;line-height:1.6;">
              These companies returned 0 jobs for ${3}+ consecutive pipeline runs.
              Claude investigated each one using ATS detection and web search.
            </p>

            <div style="margin-bottom:20px;">${summaryChips}</div>

            <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5e7eb;border-radius:6px;overflow:hidden;font-size:12px;">
              <thead>
                <tr style="background:#f9fafb;">
                  <th style="padding:10px 14px;text-align:left;font-size:11px;font-weight:600;color:#6b7280;text-transform:uppercase;letter-spacing:0.05em;">Company</th>
                  <th style="padding:10px 14px;text-align:left;font-size:11px;font-weight:600;color:#6b7280;text-transform:uppercase;letter-spacing:0.05em;">ATS</th>
                  <th style="padding:10px 14px;text-align:center;font-size:11px;font-weight:600;color:#6b7280;text-transform:uppercase;letter-spacing:0.05em;">Zero runs</th>
                  <th style="padding:10px 14px;text-align:center;font-size:11px;font-weight:600;color:#6b7280;text-transform:uppercase;letter-spacing:0.05em;">Users</th>
                  <th style="padding:10px 14px;text-align:left;font-size:11px;font-weight:600;color:#6b7280;text-transform:uppercase;letter-spacing:0.05em;">Status</th>
                  <th style="padding:10px 14px;text-align:left;font-size:11px;font-weight:600;color:#6b7280;text-transform:uppercase;letter-spacing:0.05em;">Finding</th>
                </tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>

            <p style="margin:24px 0 0;font-size:12px;color:#9ca3af;line-height:1.6;">
              Review flagged companies in the
              <a href="${process.env.NEXTAUTH_URL ?? "http://localhost:3000"}/admin/dashboard" style="color:#6366f1;text-decoration:none;">admin dashboard → Scrape warnings</a>.
              Companies marked "Auto-fixed" have already been updated in the database.
            </p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;

  const subject =
    fixed.length > 0
      ? `[Shortlist8x] ${fixed.length} scraper${fixed.length === 1 ? "" : "s"} auto-fixed, ${needsReview.length} need review`
      : `[Shortlist8x] ${report.companies.length} scraper${report.companies.length === 1 ? "" : "s"} need attention`;

  await resend.emails.send({ from, to, subject, html });
  console.log(`[health-alert] Report sent to ${to} (${report.companies.length} companies)`);
}
