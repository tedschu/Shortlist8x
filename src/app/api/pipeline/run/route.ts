import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { runPipeline } from "@/lib/pipeline/runPipeline";

// Prevent concurrent pipeline runs
let isRunning = false;

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !session.user.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (isRunning) {
    return NextResponse.json(
      { error: "Pipeline is already running. Please wait for it to finish." },
      { status: 409 }
    );
  }

  isRunning = true;
  try {
    const result = await runPipeline(session.user.id, session.user.email);
    return NextResponse.json({ ...result, status: "ok" });
  } catch (err) {
    return NextResponse.json(
      { error: String(err) },
      { status: 500 }
    );
  } finally {
    isRunning = false;
  }
}
