import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { runScraperHealthAgent, type AgentRunMode } from "@/lib/agents/scraperHealthAgent";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let mode: AgentRunMode = "manual";
  try {
    const body = await req.json();
    if (body?.mode === "daily" || body?.mode === "monthly") mode = body.mode;
  } catch {
    // no body — default to manual
  }

  try {
    const report = await runScraperHealthAgent(mode);
    return NextResponse.json(report);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
