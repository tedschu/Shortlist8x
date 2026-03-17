"use client";

import { useState } from "react";
import Link from "next/link";
import type { SetupScore } from "@/lib/setupScore";
import { SCORE_COLORS, SCORE_MAX, SCORE_EARNED_AT } from "@/lib/setupScore";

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

export const REQUIRED_TO_RUN = new Set<SegmentKey>(["companies", "preferences"]);

export const STEP_LABELS: Record<SegmentKey, string> = {
  companies: "Add target companies",
  resume: "Upload your resume",
  preferences: "Set your preferences",
  schedule: "Enable digest schedule",
  ratings: "Rate jobs as they come in",
};

export const STEP_DESCRIPTIONS: Record<SegmentKey, string> = {
  companies: "Add 1 company to unlock the pipeline. Add 5 for full score — pick ones you'd genuinely want to work at.",
  resume: "So the AI can match roles against your actual background.",
  preferences: "Target roles, seniority level, keywords — this sharpens every match.",
  schedule: "Get a ranked email digest of new postings each morning.",
  ratings: "Rate matches Poor / OK / Great to improve future recommendations.",
};

const STEP_ACTION_LABELS: Record<SegmentKey, string> = {
  companies: "Add companies",
  resume: "Upload resume",
  preferences: "Set preferences",
  schedule: "Set schedule",
  ratings: "Start rating",
};

export const SEGMENTS: { key: SegmentKey; label: string; href: string; hint: (score: SetupScore) => string }[] = [
  {
    key: "companies",
    label: "Companies",
    href: "/companies",
    hint: (s) =>
      s.companies >= 30
        ? "5+ companies tracked ✓"
        : s.companies > 0
          ? "Add more companies to earn full score (5 needed)."
          : "Add at least 1 company to unlock the pipeline, 5 for full score.",
  },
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

  const svg = (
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

  return svg;
}

function ScoreModal({ score, onClose }: { score: SetupScore; onClose: () => void }) {
  const completedCount = SEGMENTS.filter(({ key }) => score[key] >= SCORE_MAX[key]).length;
  const currentKey = SEGMENTS.find(({ key }) => score[key] < SCORE_MAX[key])?.key;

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
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">
              {score.total === 100 ? "All done" : "Start here"}
            </p>
            <h3 className="mt-1 text-base font-bold text-gray-900">
              {score.total === 100 ? "You're all set up!" : "Finish setup to unlock full insights"}
            </h3>
            <p className="mt-0.5 text-xs text-gray-500">
              ~5 minutes · {completedCount} of {SEGMENTS.length} done
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-xs font-semibold tabular-nums text-gray-500">{score.total}%</p>
            <div className="mt-1 h-1.5 w-20 rounded-full bg-gray-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-indigo-500 transition-all"
                style={{ width: `${score.total}%` }}
              />
            </div>
          </div>
        </div>

        {/* Rows */}
        <div className="mt-4 divide-y divide-gray-100">
          {SEGMENTS.map(({ key, href }) => {
            const earned = score[key] >= SCORE_EARNED_AT[key];
            const required = REQUIRED_TO_RUN.has(key);
            const isCurrent = key === currentKey;
            return (
              <Link
                key={key}
                href={href}
                onClick={onClose}
                className={`flex items-start gap-3 py-3 -mx-2 px-2 rounded-lg transition-colors group ${isCurrent ? "bg-indigo-50 hover:bg-indigo-100" : "hover:bg-gray-50"}`}
              >
                <span
                  className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 transition-colors"
                  style={{
                    borderColor: earned ? SCORE_COLORS[key] : isCurrent ? "#6366f1" : "#d1d5db",
                    background: earned ? SCORE_COLORS[key] : "transparent",
                  }}
                >
                  {earned && (
                    <svg className="h-2 w-2" viewBox="0 0 8 8" fill="none">
                      <path d="M1.5 4L3.5 6L6.5 2" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-gray-800 group-hover:text-indigo-600 transition-colors">
                      {STEP_LABELS[key]}
                    </span>
                    {required && (
                      <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700">
                        required to run
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-gray-500">{STEP_DESCRIPTIONS[key]}</p>
                </div>
                <span className="shrink-0 text-xs font-medium text-indigo-600 group-hover:text-indigo-800 transition-colors whitespace-nowrap self-center">
                  {STEP_ACTION_LABELS[key]} →
                </span>
              </Link>
            );
          })}
        </div>

        <button
          onClick={onClose}
          className="mt-5 w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Close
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
  const incomplete = score.total < 100;
  const button = (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className={`flex items-center gap-1.5 rounded-full border bg-white pl-1 pr-2.5 py-0.5 shadow-sm hover:shadow transition-shadow focus:outline-none ${celebrate || incomplete ? "border-transparent" : "border-gray-200"}`}
      title="View setup score"
    >
      <DonutSvg score={score} size={28} />
      <span className="text-xs font-semibold text-gray-700 tabular-nums">
        {score.total}%
      </span>
    </button>
  );
  return (
    <>
      {open && <ScoreModal score={score} onClose={() => setOpen(false)} />}
      {incomplete ? <span className="spinning-border-pill">{button}</span> : button}
    </>
  );
}
