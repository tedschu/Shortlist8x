"use client";

import Link from "next/link";
import { useState } from "react";
import type { SetupScore } from "@/lib/setupScore";
import { SCORE_COLORS, SCORE_MAX } from "@/lib/setupScore";
import { SetupScoreDonut } from "@/components/setup/SetupScoreDonut";

const SETUP_STEPS: { key: keyof typeof SCORE_COLORS; label: string; href: string }[] = [
  { key: "companies",   label: "Add at least 5 companies",            href: "/companies" },
  { key: "resume",      label: "Upload your resume(s)",                href: "/resumes" },
  { key: "preferences", label: "Set your job preferences",             href: "/preferences" },
  { key: "schedule",    label: "Enable a digest schedule",             href: "/" },
  { key: "ratings",     label: "Rate 5+ jobs after your first digest", href: "/digests" },
];

export default function QuickStartPanel({
  defaultOpen,
  score,
}: {
  defaultOpen: boolean;
  companyCount: number;
  hasPreferences: boolean;
  resumeCount: number;
  score: SetupScore;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="rounded-lg bg-white shadow-sm ring-1 ring-black/5 overflow-hidden">
      {/* Using div instead of button to avoid nested <button> (SetupScoreDonut renders its own button) */}
      <div
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-6 py-4 text-left hover:bg-gray-50 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3">
          {/* Stop propagation so clicking the donut opens modal, not accordion */}
          <div onClick={(e) => e.stopPropagation()}>
            <SetupScoreDonut score={score} size={62} />
          </div>
          <div>
            <h2 className="text-base font-semibold text-gray-900">Account setup</h2>
            <p className="text-xs text-gray-900">
              {score.total === 100
                ? "Fully set up — insights are optimised ✓"
                : "~5 min to complete — unlocks great job insights"}
            </p>
          </div>
        </div>
        <svg
          className={`h-4 w-4 text-gray-400 transition-transform ${open ? "rotate-180" : ""}`}
          viewBox="0 0 20 20"
          fill="currentColor"
        >
          <path
            fillRule="evenodd"
            d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"
            clipRule="evenodd"
          />
        </svg>
      </div>

      {open && (
        <div className="px-6 pb-5 border-t border-gray-100">
          <ol className="mt-4 space-y-1">
            {SETUP_STEPS.map(({ key, label, href }) => {
              const earned = score[key] >= SCORE_MAX[key];
              return (
                <li key={key}>
                  <Link
                    href={href}
                    className="flex items-center justify-between rounded-md px-2 py-1.5 -mx-2 hover:bg-gray-50 transition-colors group"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full flex-shrink-0"
                        style={{ background: earned ? SCORE_COLORS[key] : "#d1d5db" }}
                      />
                      <span
                        className={`text-sm ${
                          earned
                            ? "text-gray-400 line-through"
                            : "text-indigo-600 group-hover:text-indigo-700"
                        }`}
                      >
                        {label}
                      </span>
                    </div>
                    <span
                      className="text-xs font-medium tabular-nums"
                      style={{ color: earned ? SCORE_COLORS[key] : "#9ca3af" }}
                    >
                      {SCORE_MAX[key]}%
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
}
