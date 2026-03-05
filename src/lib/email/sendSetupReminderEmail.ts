import { Resend } from "resend";

export async function sendSetupReminderEmail(toEmail: string, name: string | null) {
  const resend = new Resend(process.env.RESEND_API_KEY);
  const from = process.env.RESEND_FROM_EMAIL ?? "onboarding@resend.dev";
  const baseUrl = process.env.NEXTAUTH_URL ?? "http://localhost:3000";
  const setupUrl = `${baseUrl}/preferences`;

  const greeting = name ? `Hey ${name.split(" ")[0]},` : "Hey,";

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:40px 16px;">
    <tr><td align="center">
      <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
        <tr>
          <td style="background:#0F0F1A;border-radius:8px 8px 0 0;padding:28px 32px;">
            <p style="margin:0;font-size:22px;font-weight:700;color:#fff;letter-spacing:-0.5px;">
              Shortlist<span style="color:#818cf8;">8x</span>
            </p>
          </td>
        </tr>
        <tr>
          <td style="background:#fff;padding:32px;border-radius:0 0 8px 8px;border:1px solid #e5e7eb;border-top:none;">
            <p style="margin:0 0 16px;font-size:16px;color:#111827;font-weight:600;">You're one step away from your first digest</p>
            <p style="margin:0 0 24px;font-size:14px;color:#6b7280;line-height:1.6;">
              ${greeting} You've verified your email — nice. Now you just need to add a few target companies and set your job preferences to start getting a personalized feed of relevant roles.
            </p>
            <a href="${setupUrl}"
               style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 28px;border-radius:6px;">
              Complete my setup →
            </a>
            <p style="margin:24px 0 0;font-size:14px;color:#6b7280;line-height:1.6;">
              It only takes a few minutes, and once you're set up your first digest will run automatically.
            </p>
            <p style="margin:16px 0 0;font-size:12px;color:#9ca3af;line-height:1.6;">
              Questions? Just reply to this email.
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
    subject: "Finish setting up your Shortlist8x account",
    html,
  });
}
