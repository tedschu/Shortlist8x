"use client";

import Link from "next/link";
import { useState } from "react";
import type { SetupScore } from "@/lib/setupScore";
import { SCORE_COLORS, SCORE_MAX } from "@/lib/setupScore";
import { DonutSvg, SEGMENTS } from "@/components/setup/SetupScoreDonut";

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
    <div>
      {/* Page header row — title left, donut toggle right */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="mt-1 text-sm text-gray-500">
            Monitor job postings across your target companies
          </p>
        </div>
        <button
          onClick={() => setOpen((o) => !o)}
          title={open ? "Hide setup checklist" : "View setup checklist"}
          className="flex items-center gap-2.5 focus:outline-none group shrink-0"
        >
          <DonutSvg score={score} size={64} />
          <div className="text-left">
            <p className="text-sm font-semibold text-gray-700 group-hover:text-gray-900 transition-colors leading-tight">
              {score.total === 100 ? "Setup ✓" : "Setup score"}
            </p>
            <p className="text-xs text-gray-400 group-hover:text-gray-500 transition-colors">
              {open ? "Click to hide" : "Click to view"}
            </p>
          </div>
        </button>
      </div>

      {/* Inline expandable panel — matches modal design */}
      {open && (
        <div className="mt-4 rounded-xl bg-white p-6 shadow-sm ring-1 ring-black/5">
          {/* Panel header */}
          <div className="flex items-center gap-4 mb-5">
            <DonutSvg score={score} size={64} />
            <div>
              <h3 className="text-base font-semibold text-gray-900">Setup score</h3>
              <p className="mt-0.5 text-sm text-gray-500">
                <span className="text-2xl font-bold text-gray-900">{score.total}%</span>
              </p>
              {score.total === 100 ? (
                <span className="mt-1 inline-block rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                  Fully set up ✓
                </span>
              ) : (
                <p className="mt-1 text-xs text-gray-400">
                  ~5 min to complete — unlocks great job insights
                </p>
              )}
            </div>
          </div>

          {/* Segment rows */}
          <div className="space-y-3">
            {SEGMENTS.map(({ key, label, href, hint }) => {
              const pts = score[key];
              const max = SCORE_MAX[key];
              const pct = max > 0 ? pts / max : 0;
              const earned = pts >= max;
              return (
                <Link
                  key={key}
                  href={href}
                  className="block rounded-lg px-2 py-1.5 -mx-2 hover:bg-gray-50 transition-colors group"
                >
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 rounded-full flex-shrink-0"
                        style={{ background: earned ? SCORE_COLORS[key] : "#d1d5db" }}
                      />
                      <span className="text-sm font-medium text-gray-700 group-hover:text-indigo-600 transition-colors">
                        {label}
                      </span>
                    </div>
                    <span
                      className="text-xs font-semibold tabular-nums"
                      style={{ color: earned ? SCORE_COLORS[key] : "#9ca3af" }}
                    >
                      {max}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-gray-100 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct * 100}%`, background: SCORE_COLORS[key] }}
                    />
                  </div>
                  <p className="mt-1 text-xs text-gray-500">{hint(score)}</p>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
