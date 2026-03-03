"use client";

import Link from "next/link";
import { useState } from "react";

export default function QuickStartPanel({
  defaultOpen,
  companyCount,
  hasPreferences,
  resumeCount,
}: {
  defaultOpen: boolean;
  companyCount: number;
  hasPreferences: boolean;
  resumeCount: number;
}) {
  const [open, setOpen] = useState(defaultOpen);

  const step1Done = companyCount > 0;
  const step2Done = hasPreferences;
  const step3Done = resumeCount > 0;

  function StepCheck({ done }: { done: boolean }) {
    return done ? (
      <span className="text-green-600 font-bold mr-1.5">✓</span>
    ) : (
      <span className="text-gray-300 mr-1.5">○</span>
    );
  }

  return (
    <div className="rounded-lg bg-white shadow-sm ring-1 ring-black/5 overflow-hidden">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-6 py-4 text-left hover:bg-gray-50 transition-colors"
      >
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold text-gray-900">Quick start</h2>
          {step1Done && step2Done && step3Done && (
            <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
              Complete
            </span>
          )}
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
      </button>

      {open && (
        <div className="px-6 pb-5 border-t border-gray-100">
          <p className="mt-3 text-sm text-gray-500">
            Open <span className="font-medium text-gray-700">Setup</span> in the nav to complete these steps:
          </p>
          <ol className="mt-3 space-y-2 text-sm text-gray-600">
            <li className="flex items-center">
              <StepCheck done={step1Done} />
              <Link href="/companies" className="text-indigo-600 hover:underline">
                Add your target companies
              </Link>
            </li>
            <li className="flex items-center">
              <StepCheck done={step2Done} />
              <Link href="/preferences" className="text-indigo-600 hover:underline">
                Set your job preferences
              </Link>
            </li>
            <li className="flex items-center">
              <StepCheck done={step3Done} />
              <Link href="/resumes" className="text-indigo-600 hover:underline">
                Upload your resume(s)
              </Link>
            </li>
            <li className="flex items-center text-gray-500">
              <span className="mr-1.5 text-gray-300">○</span>
              Click &ldquo;Run Now&rdquo; above and check your email for the digest
            </li>
          </ol>
        </div>
      )}
    </div>
  );
}
