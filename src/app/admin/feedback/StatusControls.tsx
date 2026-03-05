"use client";

import { useState, useRef } from "react";
import { updateFeedbackStatus, updateFeedbackNote } from "./actions";

const STATUS_BUTTONS: { value: string; label: string; activeClass: string }[] = [
  { value: "seen",    label: "Seen",    activeClass: "bg-blue-100 text-blue-700 border-blue-300" },
  { value: "built",   label: "Built",   activeClass: "bg-green-100 text-green-700 border-green-300" },
  { value: "ignored", label: "Ignored", activeClass: "bg-gray-200 text-gray-600 border-gray-300" },
];

interface Props {
  id: number;
  initialStatus: string;
  initialNote: string | null;
}

export default function StatusControls({ id, initialStatus, initialNote }: Props) {
  const [status, setStatus] = useState(initialStatus);
  const [note, setNote] = useState(initialNote ?? "");
  const [savingStatus, setSavingStatus] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const savedNote = useRef(initialNote ?? "");

  async function handleStatus(value: string) {
    const next = status === value ? "unseen" : value;
    setStatus(next);
    setSavingStatus(true);
    await updateFeedbackStatus(id, next);
    setSavingStatus(false);
  }

  async function handleNoteBlur() {
    if (note === savedNote.current) return;
    savedNote.current = note;
    setSavingNote(true);
    await updateFeedbackNote(id, note || null);
    setSavingNote(false);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1.5">
        {STATUS_BUTTONS.map(({ value, label, activeClass }) => (
          <button
            key={value}
            onClick={() => handleStatus(value)}
            disabled={savingStatus}
            className={`rounded border px-2 py-0.5 text-xs font-medium transition-colors disabled:opacity-50 ${
              status === value
                ? activeClass
                : "border-gray-200 bg-white text-gray-400 hover:border-gray-300 hover:text-gray-600"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-1.5">
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={handleNoteBlur}
          onKeyDown={(e) => { if (e.key === "Enter") handleNoteBlur(); }}
          placeholder="Admin note…"
          className="flex-1 rounded border border-gray-200 px-2 py-0.5 text-xs text-gray-700 placeholder-gray-300 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-200"
        />
        <button
          onClick={handleNoteBlur}
          disabled={savingNote || note === savedNote.current}
          className="shrink-0 rounded border border-gray-200 bg-white px-1.5 py-0.5 text-xs text-gray-400 hover:border-gray-300 hover:text-gray-600 disabled:opacity-40 transition-colors"
        >
          {savingNote ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}
