import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { extractTextFromPdf } from "@/lib/pdf";
import { generateCandidateProfile } from "@/lib/pipeline/generateCandidateProfile";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const resumes = await prisma.resume.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, fileName: true, createdAt: true },
  });
  return NextResponse.json(resumes);
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const formData = await request.formData();
  const file = formData.get("file") as File | null;
  const name = formData.get("name") as string | null;

  if (!file || !name) {
    return NextResponse.json(
      { error: "file and name are required" },
      { status: 400 }
    );
  }

  if (!file.name.toLowerCase().endsWith(".pdf")) {
    return NextResponse.json(
      { error: "Only PDF files are supported" },
      { status: 400 }
    );
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  let extractedText: string;
  try {
    extractedText = await extractTextFromPdf(buffer);
  } catch {
    return NextResponse.json(
      { error: "Failed to extract text from PDF. Make sure it is a text-based PDF, not a scanned image." },
      { status: 422 }
    );
  }

  if (!extractedText) {
    return NextResponse.json(
      { error: "No text could be extracted from this PDF." },
      { status: 422 }
    );
  }

  const resume = await prisma.resume.create({
    data: {
      name: name.trim(),
      fileName: file.name,
      extractedText,
      userId: session.user.id,
    },
  });

  // Regenerate candidate profile in the background
  generateCandidateProfile(session.user.id).catch((e) =>
    console.error("[profile] regen after resume upload failed:", e)
  );

  return NextResponse.json(
    { id: resume.id, name: resume.name, fileName: resume.fileName, createdAt: resume.createdAt },
    { status: 201 }
  );
}
