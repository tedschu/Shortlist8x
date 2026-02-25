import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import ResumeList from "@/components/resumes/ResumeList";

export default async function ResumesPage() {
  const session = await getServerSession(authOptions);
  const userId = session!.user!.id;
  const resumes = await prisma.resume.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, fileName: true, createdAt: true },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Resumes</h1>
        <p className="mt-1 text-sm text-gray-500">
          Upload PDF resumes to give the AI context about your background. Upload multiple resumes to signal interest in multiple role types.
        </p>
      </div>
      <ResumeList
        initialResumes={resumes.map((r) => ({
          ...r,
          createdAt: r.createdAt.toISOString(),
        }))}
      />
    </div>
  );
}
