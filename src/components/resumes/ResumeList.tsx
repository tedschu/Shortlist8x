"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import ResumeUpload from "./ResumeUpload";

interface ResumeEntry {
  id: number;
  name: string;
  fileName: string;
  createdAt: string;
}

interface Props {
  initialResumes: ResumeEntry[];
  setupScoreTotal?: number;
}

export default function ResumeList({ initialResumes, setupScoreTotal = 100 }: Props) {
  const router = useRouter();
  const [resumes, setResumes] = useState<ResumeEntry[]>(initialResumes);
  const [deleting, setDeleting] = useState<number | null>(null);

  function handleUploaded(resume: ResumeEntry) {
    setResumes((prev) => [resume, ...prev]);
    router.refresh();
  }

  async function handleDelete(id: number) {
    if (!confirm("Delete this resume?")) return;
    setDeleting(id);
    try {
      await fetch(`/api/resumes/${id}`, { method: "DELETE" });
      setResumes((prev) => prev.filter((r) => r.id !== id));
      router.refresh();
    } finally {
      setDeleting(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg bg-white ring-1 ring-black/5 p-6 shadow-sm">
        <h2 className="mb-4 text-base font-semibold text-gray-900">Upload a resume</h2>
        <ResumeUpload onUploaded={handleUploaded} />
      </div>

      <div className="rounded-lg bg-white ring-1 ring-black/5 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
          <h2 className="text-base font-semibold text-gray-900">
            Uploaded resumes{" "}
            <span className="ml-1 text-sm font-normal text-gray-400">
              ({resumes.length})
            </span>
          </h2>
        </div>
        {resumes.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-400">
            No resumes uploaded yet. All uploaded resumes are used together for AI ranking.
          </div>
        ) : (
          <ul className="divide-y divide-gray-100">
            {resumes.map((resume) => (
              <li key={resume.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-gray-900">{resume.name}</p>
                  <p className="text-xs text-gray-400">{resume.fileName}</p>
                </div>
                <button
                  onClick={() => handleDelete(resume.id)}
                  disabled={deleting === resume.id}
                  className="text-sm text-red-500 hover:underline disabled:opacity-50"
                >
                  {deleting === resume.id ? "Deleting…" : "Delete"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {resumes.length > 0 && (
        <p className="text-sm text-gray-500">
          All {resumes.length} resume{resumes.length !== 1 ? "s" : ""} will be used together during AI ranking. Multiple resumes signal that you are open to multiple role types.
        </p>
      )}

      {/* Next step */}
      {setupScoreTotal < 100 && (
        <div className="flex items-center justify-end gap-3">
          <Link
            href="/preferences"
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors"
          >
            Skip &amp; finish profile →
          </Link>
          {resumes.length > 0 ? (
            <Link
              href="/preferences"
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors"
            >
              Save &amp; finish profile →
            </Link>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-100 px-4 py-2 text-sm font-semibold text-indigo-300 cursor-not-allowed select-none">
              Save &amp; finish profile →
            </span>
          )}
        </div>
      )}
    </div>
  );
}
