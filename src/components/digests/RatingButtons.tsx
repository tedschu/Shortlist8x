"use client";

import { useState, useRef } from "react";

type Rating = "poor" | "ok" | "great";

interface Props {
  digestId: number;
  jobId: number;
  initialRating: string | null;
  initialRatingNote?: string | null;
}

const BUTTONS: { value: Rating; label: string; activeClass: string }[] = [
  { value: "poor", label: "Poor", activeClass: "bg-red-100 text-red-700 border-red-300" },
  { value: "ok", label: "OK", activeClass: "bg-yellow-100 text-yellow-700 border-yellow-300" },
  { value: "great", label: "Great", activeClass: "bg-green-100 text-green-700 border-green-300" },
];

export default function RatingButtons({ digestId, jobId, initialRating, initialRatingNote }: Props) {
  const [rating, setRating] = useState<Rating | null>(initialRating as Rating | null);
  const [note, setNote] = useState<string>(initialRatingNote ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const savedNote = useRef<string>(initialRatingNote ?? "");
  const [noteSaved, setNoteSaved] = useState<boolean>(!!initialRatingNote);

  async function patch(data: { rating?: string | null; ratingNote?: string | null }) {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/digests/${digestId}/jobs/${jobId}/rate`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.error ?? `Error ${res.status}`);
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleRate(value: Rating) {
    const next = rating === value ? null : value;
    setRating(next);
    await patch({ rating: next });
  }

  async function handleNoteBlur() {
    if (note === savedNote.current) return;
    savedNote.current = note;
    await patch({ ratingNote: note || null });
    if (note) setNoteSaved(true);
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-1.5">
        <span className="text-xs text-gray-400 mr-0.5">Rate:</span>
        {BUTTONS.map(({ value, label, activeClass }) => (
          <button
            key={value}
            onClick={() => handleRate(value)}
            disabled={saving}
            title={`Mark as ${label}`}
            className={`rounded border px-2 py-0.5 text-xs font-medium transition-colors disabled:opacity-50 ${
              rating === value
                ? activeClass
                : "border-gray-200 bg-white text-gray-500 hover:border-gray-300 hover:bg-gray-50"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {rating && (
        <div className="w-full mt-1 space-y-1">
          {!noteSaved && (
            <p className="text-xs text-gray-500">
              Share context on your rating — it helps improve future recommendations.
            </p>
          )}
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") handleNoteBlur(); }}
              onBlur={handleNoteBlur}
              placeholder={
                rating === "great" ? "e.g. Strong match on B2B SaaS and growth stage" :
                rating === "ok" ? "e.g. Interesting but too junior for where I'm targeting" :
                "e.g. Too far from my experience, or wrong industry"
              }
              className="flex-1 rounded border border-gray-300 px-2 py-1 text-xs text-gray-700 placeholder-gray-400 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-300"
            />
            <button
              onClick={handleNoteBlur}
              disabled={saving || note === savedNote.current}
              className="shrink-0 rounded border border-gray-200 bg-white px-2 py-1 text-xs text-gray-500 hover:border-gray-300 hover:bg-gray-50 disabled:opacity-40 transition-colors"
            >
              Save
            </button>
          </div>
        </div>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
