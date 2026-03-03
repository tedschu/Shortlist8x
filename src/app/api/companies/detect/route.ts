import { NextResponse } from "next/server";
import { detectAtsFromUrl, BLOCKED_HOSTS } from "@/lib/detectAts";

export async function POST(request: Request) {
  let rawUrl: string;
  try {
    const body = await request.json();
    rawUrl = (body.url ?? "").trim();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (!rawUrl) {
    return NextResponse.json({ error: "url is required" }, { status: 400 });
  }

  // Add protocol if missing so URL parsing works
  if (!rawUrl.startsWith("http://") && !rawUrl.startsWith("https://")) {
    rawUrl = `https://${rawUrl}`;
  }

  // Block job aggregators — this tool tracks individual company job boards, not search engines
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    if (BLOCKED_HOSTS.has(host)) {
      return NextResponse.json(
        {
          error:
            `${host} is a job aggregator, not a company job board. Add individual companies by pasting their careers page URL (e.g. stripe.com/jobs) or their direct Greenhouse, Lever, or Ashby board URL.`,
        },
        { status: 422 }
      );
    }
  } catch {
    // invalid URL — let the detection below handle it
  }

  const result = await detectAtsFromUrl(rawUrl);

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: 422 });
  }

  return NextResponse.json(result);
}
