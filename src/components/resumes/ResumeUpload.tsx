"use client";

import { useState } from "react";

interface ResumeEntry {
  id: number;
  name: string;
  fileName: string;
  createdAt: string;
}

interface Props {
  onUploaded: (resume: ResumeEntry) => void;
}

export default function ResumeUpload({ onUploaded }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;

    // Derive name from filename, stripping the .pdf extension
    const name = file.name.replace(/\.pdf$/i, "");

    setError(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("name", name);

      const res = await fetch("/api/resumes", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const data = await res.json();
        setError(data.error ?? "Upload failed");
        return;
      }

      const resume = await res.json();
      onUploaded(resume);
      setFile(null);
      const input = document.getElementById("resume-file") as HTMLInputElement;
      if (input) input.value = "";
    } finally {
      setUploading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <input
          id="resume-file"
          type="file"
          accept=".pdf"
          required
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="block w-full text-sm text-gray-500 file:mr-4 file:rounded-md file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-indigo-700 hover:file:bg-indigo-100"
        />
        <p className="mt-1 text-xs text-gray-400">
          Text-based PDFs only (not scanned images). Text is extracted and stored for AI ranking.
        </p>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <button
        type="submit"
        disabled={uploading || !file}
        className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
      >
        {uploading ? "Uploading…" : "Upload resume"}
      </button>
    </form>
  );
}
