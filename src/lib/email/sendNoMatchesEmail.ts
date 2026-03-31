import { Resend } from "resend";
import { buildUnsubscribeUrl } from "@/lib/unsubscribeToken";

export async function sendNoMatchesEmail(
  toEmail: string,
  activeCompanyCount: number,
  userId: string,
): Promise<void> {
  const resend = new Resend(process.env.RESEND_API_KEY);
  const from = process.env.RESEND_FROM_EMAIL ?? "onboarding@resend.dev";
  const baseUrl = process.env.NEXTAUTH_URL ?? "http://localhost:3000";

  const companiesUrl = `${baseUrl}/companies`;
  const preferencesUrl = `${baseUrl}/preferences`;
  const unsubscribeUrl = buildUnsubscribeUrl(userId);

  const fewCompanies = activeCompanyCount < 15;

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:40px 16px;">
    <tr><td align="center">
      <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">

        <!-- Header -->
        <tr>
          <td style="background:#0F0F1A;border-radius:8px 8px 0 0;padding:24px 32px;">
            <p style="margin:0;font-size:20px;font-weight:700;color:#fff;letter-spacing:-0.5px;">
              Shortlist<span style="color:#818cf8;">8x</span>
            </p>
          </td>
        </tr>

        <!-- Body -->
        <tr>
          <td style="background:#fff;padding:32px;border-radius:0 0 8px 8px;border:1px solid #e5e7eb;border-top:none;">

            <p style="margin:0 0 8px;font-size:16px;font-weight:600;color:#111827;">
              No new matches in the last 3 digests
            </p>
            <p style="margin:0 0 24px;font-size:14px;color:#6b7280;line-height:1.6;">
              Your pipeline has been running but hasn't found any jobs that meet your criteria recently.
              This is usually down to one of two things: your tracked companies haven't posted new roles,
              or your preferences are filtering out most of what they have.
            </p>

            ${fewCompanies ? `
            <!-- Add more companies nudge -->
            <table width="100%" cellpadding="0" cellspacing="0" style="background:#eef2ff;border-radius:8px;margin-bottom:20px;">
              <tr>
                <td style="padding:16px 20px;">
                  <p style="margin:0 0 6px;font-size:13px;font-weight:600;color:#3730a3;">
                    You're tracking ${activeCompanyCount} ${activeCompanyCount === 1 ? "company" : "companies"} — more coverage means more matches
                  </p>
                  <p style="margin:0 0 12px;font-size:13px;color:#4338ca;line-height:1.5;">
                    Most users with 15+ companies see relevant roles every 2–3 days. Adding a few
                    more boards — especially at companies where you already have connections — can
                    make a big difference.
                  </p>
                  <a href="${companiesUrl}"
                     style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;font-size:13px;font-weight:600;padding:10px 20px;border-radius:6px;">
                    Add more companies →
                  </a>
                </td>
              </tr>
            </table>
            ` : ""}

            <!-- Check preferences -->
            <p style="margin:0 0 12px;font-size:14px;color:#374151;line-height:1.6;">
              It's also worth checking that your <strong>target roles, locations, and seniority levels</strong>
              aren't set too narrowly. If they are, the AI may be scoring most jobs below your match threshold.
            </p>
            <a href="${preferencesUrl}"
               style="display:inline-block;background:#f3f4f6;color:#374151;text-decoration:none;font-size:13px;font-weight:500;padding:10px 20px;border-radius:6px;border:1px solid #e5e7eb;">
              Review my preferences →
            </a>

            <!-- Footer note -->
            <p style="margin:28px 0 0;font-size:12px;color:#9ca3af;line-height:1.6;">
              We'll keep running your digest as scheduled. This email only sends after 3 consecutive
              runs with no matches — you won't get it every day.
              &bull; <a href="${unsubscribeUrl}" style="color:#9ca3af;text-decoration:underline;">Unsubscribe</a>
            </p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;

  await resend.emails.send({
    from,
    to: toEmail,
    subject: "Shortlist8x — no matches in your last 3 digests",
    html,
  });
}
