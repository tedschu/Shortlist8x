"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import type { SetupScore } from "@/lib/setupScore";
import { SetupScoreBadge } from "./SetupScoreDonut";

interface Props {
  score: SetupScore;
  earned: boolean;
  hint: string;
  doneText: string;
  congratsText: string;
  nextHref?: string;
  nextLabel?: string;
  initialCelebrating?: boolean;
}

export default function SetupPageBadge({
  score,
  earned,
  hint,
  doneText,
  congratsText,
  nextHref,
  nextLabel = "Next step →",
  initialCelebrating = false,
}: Props) {
  const [celebrating, setCelebrating] = useState(initialCelebrating);
  const prevEarned = useRef(earned);

  // Kick off 20s timer on first mount if celebrating (e.g. just onboarded)
  useEffect(() => {
    if (!initialCelebrating) return;
    const t = setTimeout(() => setCelebrating(false), 20000);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Also fire when earned transitions false → true within the same session
  useEffect(() => {
    if (!prevEarned.current && earned) {
      setCelebrating(true);
      const t = setTimeout(() => setCelebrating(false), 20000);
      prevEarned.current = earned;
      return () => clearTimeout(t);
    }
    prevEarned.current = earned;
  }, [earned]);

  return (
    <div className="flex flex-col items-start sm:items-end gap-2 shrink-0">
      {/* Badge with optional spinning gradient border */}
      <div
        className={`relative inline-flex rounded-full overflow-hidden ${celebrating ? "p-[5px]" : ""}`}
      >
        {celebrating && (
          <div
            className="absolute -inset-8 animate-spin"
            style={{
              background:
                "conic-gradient(#818cf8, #34d399, #a78bfa, #fbbf24, #fb7185, #818cf8)",
              animationDuration: "2.5s",
            }}
          />
        )}
        <div className="relative">
          <SetupScoreBadge score={score} celebrate={celebrating} />
        </div>
      </div>

      {/* Hint / congrats text */}
      <p className="text-xs sm:text-right max-w-[220px] leading-snug">
        {celebrating ? (
          <span className="text-green-700 font-medium">
            {congratsText}
            {nextHref && (
              <>
                {" "}
                <Link href={nextHref} className="underline hover:text-green-900">
                  {nextLabel}
                </Link>
              </>
            )}
          </span>
        ) : earned ? (
          <span className="text-green-600">{doneText}</span>
        ) : (
          <span className="text-gray-400">{hint}</span>
        )}
      </p>
    </div>
  );
}
