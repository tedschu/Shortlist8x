import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Resend } from "resend";

export async function POST(req: NextRequest) {
  const resend = new Resend(process.env.RESEND_API_KEY);
  const session = await getServerSession(authOptions);
  const body = await req.json();

  const { type, message, contact } = body as {
    type: string;
    message: string;
    contact?: string;
  };

  if (!type || !message?.trim()) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  const feedback = await prisma.feedback.create({
    data: {
      type,
      message: message.trim(),
      contact: contact?.trim() || null,
      userId: session?.user?.id ?? null,
    },
  });

  // Send notification email (fire-and-forget)
  const userLabel = session?.user?.email ?? contact?.trim() ?? "Anonymous";
  resend.emails.send({
    from: "Shortlist8x <noreply@shortlist8x.com>",
    to: "ted.schuster@gmail.com",
    subject: `[Feedback] ${type.charAt(0).toUpperCase() + type.slice(1)} from ${userLabel}`,
    html: `
      <p><strong>Type:</strong> ${type}</p>
      <p><strong>From:</strong> ${userLabel}</p>
      <p><strong>Message:</strong></p>
      <p style="white-space:pre-wrap;">${message.trim()}</p>
      <hr>
      <p style="color:#6b7280;font-size:12px;">Feedback #${feedback.id} — <a href="${process.env.NEXTAUTH_URL}/admin/feedback">View all feedback</a></p>
    `,
  }).catch(() => {/* non-critical */});

  return NextResponse.json({ ok: true });
}
