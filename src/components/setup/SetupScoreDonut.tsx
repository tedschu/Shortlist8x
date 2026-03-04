"use client";

import { useState } from "react";
import Link from "next/link";
import type { SetupScore } from "@/lib/setupScore";
import { SCORE_COLORS, SCORE_MAX } from "@/lib/setupScore";

// SVG donut using the "circumference = 100" trick.
// r ≈ 15.9155 → circumference = 2π × 15.9155 ≈ 100
// Each segment: dasharray="${pts} ${100-pts}", dashoffset="${100-cumulative}"
// Rotate group -90deg so the ring starts at the 12 o'clock position.
const R = 15.9155;
const CX = 22;
const CY = 22;
const STROKE_WIDTH = 4;
const GAP = 1; // gap between segments in "score units"

type SegmentKey = keyof typeof SCORE_COLORS;

export const SEGMENTS: { key: SegmentKey; label: string; href: string; hint: (score: SetupScore) => string }[] = [
  {
    key: "resume",
    label: "Resume",
    href: "/resumes",
    hint: (s) =>
      s.resume >= 20
        ? "Resume uploaded ✓"
        : "Upload at least one resume so the AI can match against your background.",
  },
  {
    key: "companies",
    label: "Companies",
    href: "/companies",
    hint: (s) =>
      s.companies >= 30
        ? "5+ companies tracked ✓"
        : "Track at least 5 companies to earn this score.",
  },
  {
    key: "preferences",
    label: "Preferences",
    href: "/preferences",
    hint: (s) => {
      if (s.preferences >= 30) return "All preference fields set ✓";
      return "Set target roles, seniority levels, and keywords in Preferences.";
    },
  },
  {
    key: "schedule",
    label: "Schedule",
    href: "/",
    hint: (s) =>
      s.schedule >= 10
        ? "Automatic schedule enabled ✓"
        : "Enable a digest schedule on the Dashboard so you never miss new listings.",
  },
  {
    key: "ratings",
    label: "Job ratings",
    href: "/digests",
    hint: (s) =>
      s.ratings >= 10
        ? "5+ jobs rated ✓ — insights will auto-refresh weekly."
        : "Rate at least 5 jobs after each digest (Poor / OK / Great) to earn this score.",
  },
];

export function DonutSvg({ score, size }: { score: SetupScore; size: number }) {
  let cumulative = 0;

  const segments = SEGMENTS.map(({ key }) => {
    const pts = score[key];
    const max = SCORE_MAX[key];
    const filled = pts > 0 ? Math.max(0, (pts / 100) * 100 - GAP) : 0;
    const offset = 100 - cumulative;
    cumulative += (max / 100) * 100;

    return { key, filled, offset, color: SCORE_COLORS[key], pts, max };
  });

  return (
    <svg width={size} height={size} viewBox="0 0 44 44">
      {/* Track (grey background ring) */}
      <circle
        cx={CX} cy={CY} r={R}
        fill="none"
        stroke="#e5e7eb"
        strokeWidth={STROKE_WIDTH}
      />
      {/* Coloured segments */}
      <g transform={`rotate(-90 ${CX} ${CY})`}>
        {segments.map(({ key, filled, offset, color }) => (
          <circle
            key={key}
            cx={CX} cy={CY} r={R}
            fill="none"
            stroke={color}
            strokeWidth={STROKE_WIDTH}
            strokeDasharray={`${filled} ${100 - filled}`}
            strokeDashoffset={offset}
            strokeLinecap="butt"
          />
        ))}
      </g>
      {/* Percentage in centre */}
      <text
        x={CX} y={CY + 0.5}
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize={size < 50 ? "7" : "9"}
        fontWeight="700"
        fill="#1f2937"
      >
        {score.total}%
      </text>
    </svg>
  );
}

function ScoreModal({ score, onClose }: { score: SetupScore; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center gap-4">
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

        {/* Rows */}
        <div className="mt-5 space-y-3">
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
                {/* Progress bar */}
                <div className="h-1.5 w-full rounded-full bg-gray-100 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${pct * 100}%`,
                      background: SCORE_COLORS[key],
                    }}
                  />
                </div>
                <p className="mt-1 text-xs text-gray-500">{hint(score)}</p>
              </Link>
            );
          })}
        </div>

        <button
          onClick={onClose}
          className="mt-6 w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Got it
        </button>
      </div>
    </div>
  );
}

/** Full-size donut for QuickStartPanel header */
export function SetupScoreDonut({ score, size = 52 }: { score: SetupScore; size?: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {open && <ScoreModal score={score} onClose={() => setOpen(false)} />}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex flex-col items-center focus:outline-none"
        title="View setup score breakdown"
      >
        <DonutSvg score={score} size={size} />
      </button>
    </>
  );
}

/** Small badge for setup page headers */
export function SetupScoreBadge({ score, celebrate = false }: { score: SetupScore; celebrate?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {open && <ScoreModal score={score} onClose={() => setOpen(false)} />}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`flex items-center gap-1.5 rounded-full border bg-white pl-1 pr-2.5 py-0.5 shadow-sm hover:shadow transition-shadow focus:outline-none ${celebrate ? "border-transparent" : "border-gray-200"}`}
        title="View setup score"
      >
        <DonutSvg score={score} size={28} />
        <span className="text-xs font-semibold text-gray-700 tabular-nums">
          {score.total}%
        </span>
      </button>
    </>
  );
}
