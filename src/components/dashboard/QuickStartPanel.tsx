"use client";

import Link from "next/link";
import { useState } from "react";
import type { SetupScore } from "@/lib/setupScore";
import { SCORE_COLORS, SCORE_MAX, SCORE_EARNED_AT } from "@/lib/setupScore";
import { DonutSvg, SEGMENTS, REQUIRED_TO_RUN, STEP_LABELS, STEP_DESCRIPTIONS } from "@/components/setup/SetupScoreDonut";
import SampleDigestBanner from "./SampleDigestBanner";
import OnboardingPanel from "./OnboardingPanel";

const STEP_ACTION_LABELS: Record<string, string> = {
  companies: "Add companies",
  resume: "Upload resume",
  preferences: "Set preferences",
  schedule: "Set schedule",
  ratings: "Start rating",
};

function SectionDivider({ label, right, highlight }: { label: string; right?: React.ReactNode; highlight?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <span className={`text-xs font-semibold uppercase tracking-widest whitespace-nowrap ${
        highlight
          ? "rounded-full bg-indigo-100 px-3 py-1 text-indigo-600"
          : "text-indigo-500"
      }`}>
        {label}
      </span>
      <div className="flex-1 h-px bg-gray-200" />
      {right}
    </div>
  );
}

export default function QuickStartPanel({
  defaultOpen,
  firstName,
  companyCount,
  score,
  hasRunDigest,
}: {
  defaultOpen: boolean;
  firstName?: string;
  companyCount: number;
  hasPreferences: boolean;
  resumeCount: number;
  score: SetupScore;
  hasRunDigest: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const completedCount = SEGMENTS.filter(
    ({ key }) => score[key] >= SCORE_EARNED_AT[key],
  ).length;
  const totalCount = SEGMENTS.length;

  const isNewUser = companyCount === 0;

  return (
    <div className="space-y-8">
      {/* Welcome header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-base text-gray-500">
            Welcome to Shortlist8x{firstName ? `, ${firstName}` : ""}.
          </p>
          <h1 className="mt-1 text-2xl font-bold text-gray-900">
            Relationships beat applications.
          </h1>
          <p className="mt-1 text-base leading-relaxed text-gray-600">
            You pick the companies. We watch their job boards, score every new posting against your profile, and surface the connections that can get you referred.
          </p>
        </div>
        {/* Donut icon: always show when score panel is collapsed */}
        {!open && (
          <button
            onClick={() => setOpen(true)}
            title="Show setup checklist"
            className="flex items-center gap-2.5 focus:outline-none group shrink-0"
          >
            <DonutSvg score={score} size={52} />
            <div className="text-left">
              <p className="text-sm font-semibold text-gray-700 group-hover:text-gray-900 transition-colors leading-tight">
                {score.total === 100 ? "Setup ✓" : "Setup score"}
              </p>
              <p className="text-xs text-gray-400 group-hover:text-gray-500 transition-colors">
                Click to view
              </p>
            </div>
          </button>
        )}
      </div>

      {/* New user flow: sample banner + onboarding panel */}
      {isNewUser && (
        <>
          {!hasRunDigest && <SampleDigestBanner />}
          <OnboardingPanel />
        </>
      )}

      {/* Setup score panel */}
      {(!isNewUser || open) && (
        <div>
          <SectionDivider
            label="Start here"
            highlight
            right={
              open ? (
                <button
                  onClick={() => setOpen(false)}
                  className="text-xs text-gray-400 hover:text-gray-600 transition-colors shrink-0"
                  title="Hide setup checklist"
                >
                  ✕ Hide
                </button>
              ) : null
            }
          />

          {open && (
            <div className="mt-4 rounded-xl bg-white p-6 shadow-sm ring-1 ring-black/5">
              {/* Panel header */}
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-base font-bold text-gray-900">
                    {score.total === 100
                      ? "You're all set up!"
                      : "Finish setup to unlock full insights"}
                  </h3>
                  <p className="mt-0.5 text-xs text-gray-500">
                    ~5 minutes · {completedCount} of {totalCount} done
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <DonutSvg score={score} size={52} />
                  <button
                    onClick={() => setOpen(false)}
                    className="text-xs text-gray-400 hover:text-gray-600 transition-colors"
                    title="Hide setup checklist"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Step rows */}
              {(() => {
                const currentKey = SEGMENTS.find(
                  ({ key }) => score[key] < SCORE_MAX[key],
                )?.key;
                return (
                  <div className="mt-4 divide-y divide-gray-100">
                    {SEGMENTS.map(({ key, href }) => {
                      const earned = score[key] >= SCORE_EARNED_AT[key];
                      const required = REQUIRED_TO_RUN.has(key);
                      const isCurrent = key === currentKey;
                      return (
                        <Link
                          key={key}
                          href={href}
                          className={`flex items-start gap-3 py-3 -mx-2 px-2 rounded-lg transition-colors group ${isCurrent ? "bg-indigo-50 hover:bg-indigo-100" : "hover:bg-gray-50"}`}
                        >
                          {/* Circle indicator */}
                          <span
                            className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 transition-colors"
                            style={{
                              borderColor: earned
                                ? SCORE_COLORS[key]
                                : isCurrent
                                  ? "#6366f1"
                                  : "#d1d5db",
                              background: earned
                                ? SCORE_COLORS[key]
                                : "transparent",
                            }}
                          >
                            {earned && (
                              <svg
                                className="h-2 w-2 text-white"
                                viewBox="0 0 8 8"
                                fill="currentColor"
                              >
                                <path
                                  d="M1.5 4L3.5 6L6.5 2"
                                  stroke="white"
                                  strokeWidth="1.5"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  fill="none"
                                />
                              </svg>
                            )}
                          </span>
                          <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center sm:gap-4">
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
                              <p className="mt-0.5 text-xs text-gray-500">
                                {STEP_DESCRIPTIONS[key]}
                              </p>
                            </div>
                            <span className="mt-1.5 sm:mt-0 shrink-0 text-xs font-medium text-indigo-600 group-hover:text-indigo-800 transition-colors whitespace-nowrap">
                              {STEP_ACTION_LABELS[key]} →
                            </span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
