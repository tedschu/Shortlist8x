"use client";

import { useState } from "react";

interface Props {
  initialProfile: string | null | undefined;
  initialUpdatedAt: string | null;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function CandidateProfilePanel({ initialProfile, initialUpdatedAt }: Props) {
  const [profile, setProfile] = useState<string>(initialProfile ?? "");
  const [updatedAt, setUpdatedAt] = useState<string | null>(initialUpdatedAt);
  const [status, setStatus] = useState<"idle" | "regenerating" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  async function handleRegenerate() {
    setStatus("regenerating");
    setError(null);
    try {
      const res = await fetch("/api/preferences/profile", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to generate profile");
        setStatus("error");
        return;
      }
      setProfile(data.candidateProfile);
      setUpdatedAt(data.candidateProfileUpdatedAt ?? null);
      setStatus("idle");
    } catch (err) {
      setError(String(err));
      setStatus("error");
    }
  }

  async function handleSave() {
    setStatus("saving");
    setError(null);
    try {
      const res = await fetch("/api/preferences/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateProfile: profile }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to save profile");
        setStatus("error");
        return;
      }
      setUpdatedAt(data.candidateProfileUpdatedAt ?? null);
      setStatus("saved");
      setTimeout(() => setStatus("idle"), 2500);
    } catch (err) {
      setError(String(err));
      setStatus("error");
    }
  }

  const busy = status === "regenerating" || status === "saving";

  return (
    <div className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-black/5 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Your candidate profile</h2>
          <p className="mt-1 text-sm text-gray-500">
            This AI-generated summary of your background and goals is what the scoring model reads
            when evaluating job matches. Edit it to correct anything, or regenerate it after
            updating your resume or preferences.
          </p>
        </div>
        <div className="flex flex-col items-end gap-1 flex-shrink-0">
          <button
            onClick={handleRegenerate}
            disabled={busy}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            {status === "regenerating" ? "Generating…" : "Regenerate"}
          </button>
          <p className="text-xs text-gray-400">
            {updatedAt ? `Last updated: ${formatDate(updatedAt)}` : "Never generated"}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-md bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
      )}

      {profile ? (
        <div className="space-y-2">
          <textarea
            value={profile}
            onChange={(e) => { setProfile(e.target.value); setStatus("idle"); }}
            rows={12}
            className="w-full rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700 leading-relaxed focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-400 resize-y"
          />
          <div className="flex justify-end">
            <button
              onClick={handleSave}
              disabled={busy}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors"
            >
              {status === "saving" ? "Saving…" : status === "saved" ? "Saved ✓" : "Save edits"}
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-md bg-gray-50 border border-gray-200 px-4 py-6 text-center">
          <p className="text-sm text-gray-400 mb-3">
            No profile yet. Add a resume or preferences, then generate your profile.
          </p>
          <button
            onClick={handleRegenerate}
            disabled={busy}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors"
          >
            {status === "regenerating" ? "Generating…" : "Generate profile"}
          </button>
        </div>
      )}
    </div>
  );
}
