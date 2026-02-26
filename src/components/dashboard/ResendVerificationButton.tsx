"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";

export default function ResendVerificationButton() {
  const { data: session } = useSession();
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");

  async function handleResend() {
    if (status === "sending" || status === "sent") return;
    setStatus("sending");
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: session?.user?.email }),
      });
      setStatus(res.ok ? "sent" : "error");
    } catch {
      setStatus("error");
    }
  }

  if (status === "sent") {
    return <span className="text-amber-800 font-medium">Verification email sent — check your inbox.</span>;
  }

  if (status === "error") {
    return <span className="text-red-700">Failed to send. Please try again.</span>;
  }

  return (
    <button
      onClick={handleResend}
      disabled={status === "sending"}
      className="font-medium underline underline-offset-2 hover:text-amber-900 disabled:opacity-50"
    >
      {status === "sending" ? "Sending…" : "Resend verification email →"}
    </button>
  );
}
