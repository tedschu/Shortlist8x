"use client";

import { useState } from "react";

function BuildingIcon() {
  return (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 21h16.5M4.5 3h15M5.25 3v18m13.5-18v18M9 6.75h1.5m-1.5 3h1.5m-1.5 3h1.5m3-6H15m-1.5 3H15m-1.5 3H15M9 21v-3.375c0-.621.504-1.125 1.125-1.125h3.75c.621 0 1.125.504 1.125 1.125V21" />
    </svg>
  );
}

function InboxStackIcon() {
  return (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M7.875 14.25l1.214 1.942a2.25 2.25 0 001.908 1.058h2.006c.776 0 1.497-.4 1.908-1.058l1.214-1.942M2.41 9h4.636a2.25 2.25 0 011.872 1.002l.164.246a2.25 2.25 0 001.872 1.002h2.092a2.25 2.25 0 001.872-1.002l.164-.246A2.25 2.25 0 0116.954 9h4.636M2.41 9a2.25 2.25 0 00-.16.832V12a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 12V9.832c0-.287-.055-.57-.16-.832M2.41 9a2.25 2.25 0 01.382-.632l3.285-3.832a2.25 2.25 0 011.708-.786h8.43c.657 0 1.281.287 1.709.786l3.284 3.832c.163.19.291.404.382.632M4.5 20.25h15A2.25 2.25 0 0021.75 18v-2.625c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125V18a2.25 2.25 0 002.25 2.25z" />
    </svg>
  );
}

function UsersIcon() {
  return (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" />
    </svg>
  );
}

const CARDS = [
  {
    id: "shortlist",
    num: "01",
    Icon: BuildingIcon,
    title: "Set up your shortlist",
    subtitle: "Starting with target companies",
    description:
      "Pick 5–10 companies you'd genuinely want to work at, upload your resume, and set your role preferences. Shortlist8x watches their job boards daily so you never miss a new posting.",
    link: null as string | null,
  },
  {
    id: "digest",
    num: "02",
    Icon: InboxStackIcon,
    title: "Get a ranked digest, then rate your matches",
    subtitle: null as string | null,
    description:
      "Each morning, new postings are scraped, filtered, and AI-scored against your profile. Rate each match — Poor, OK, or Great — and the scores get sharper over time.",
    link: "See an example digest →",
  },
  {
    id: "connect",
    num: "03",
    Icon: UsersIcon,
    title: "Get connected & apply",
    subtitle: null as string | null,
    description:
      "Every listing links to LinkedIn connections at that company. Use them to get a referral or warm intro before you apply — dramatically improving your odds.",
    link: null as string | null,
  },
];

const MOCK_JOBS = [
  {
    company: "Mercury",
    title: "GTM Engineer",
    score: "10/10",
    scoreTier: "green",
    location: "Austin · Chicago · New York City · San Francisco",
    assessment:
      "Exceptional fit; matches candidate's target role and 'GREAT' ratings for GTM-focused positions, blending technical depth with strategic customer-facing execution.",
  },
  {
    company: "Toast",
    title: "Forward Deployment Engineer",
    score: "9/10",
    scoreTier: "indigo",
    location: "Remote, USA",
    assessment:
      "Strong match; role requires bridging engineering and go-to-market teams — directly aligned with candidate's cross-functional background and recent work on AI-driven workflows.",
  },
  {
    company: "Stripe",
    title: "Product Strategy & Operations",
    score: "9/10",
    scoreTier: "indigo",
    location: "NYC · Seattle · San Francisco · Remote",
    assessment:
      "Excellent fit; mirrors candidate's experience in product strategy and GTM operations, with emphasis on analytical frameworks, stakeholder alignment, and cross-functional execution.",
  },
  {
    company: "Toast",
    title: "Senior Product Manager, GTM Revenue",
    score: "8/10",
    scoreTier: "amber",
    location: "Remote, US",
    assessment:
      "Very strong alignment with candidate's background in revenue-focused product management; well-positioned given prior experience acting as the bridge between engineering and sales.",
  },
];

function scoreClass(tier: string) {
  if (tier === "green") return "bg-green-100 text-green-700";
  if (tier === "indigo") return "bg-indigo-100 text-indigo-700";
  if (tier === "amber") return "bg-amber-100 text-amber-700";
  return "bg-gray-100 text-gray-600";
}

function DigestModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Dark header — matches email template */}
        <div className="bg-[#0F0F1A] px-6 py-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-base font-bold text-white">
                Shortlist<span className="text-indigo-400">8x</span> Daily Digest
              </p>
              <p className="mt-0.5 text-xs text-gray-400">Wednesday, March 11, 2026</p>
            </div>
            <button
              onClick={onClose}
              className="mt-0.5 text-gray-500 hover:text-gray-300 transition-colors text-lg leading-none"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Stats bar */}
        <div className="bg-gray-50 border-b border-gray-200 px-6 py-2.5">
          <p className="text-xs text-gray-500">
            <span className="font-semibold text-gray-700">12 relevant jobs</span>
            {" · "}1,622 scraped across 22 companies{" · "}674 pre-filtered{" · "}50 AI-scored
          </p>
        </div>

        {/* Job list */}
        <div className="bg-white divide-y divide-gray-100 max-h-[55vh] overflow-y-auto">
          {MOCK_JOBS.map((job, i) => (
            <div key={i} className="px-6 py-4">
              <div className="flex items-start gap-3">
                {/* Score badge */}
                <span
                  className={`mt-0.5 shrink-0 rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${scoreClass(job.scoreTier)}`}
                >
                  {job.score}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-gray-900">{job.title}</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {job.company} · {job.location}
                  </p>
                  <p className="mt-1.5 text-xs text-gray-500 leading-relaxed italic">
                    &ldquo;{job.assessment}&rdquo;
                  </p>
                  {/* Action links */}
                  <div className="mt-2.5 flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center rounded-full border border-gray-200 px-3 py-1 text-xs text-gray-600 cursor-default select-none">
                      View job →
                    </span>
                    <span className="inline-flex items-center rounded-full border border-[#0a66c2]/30 px-3 py-1 text-xs text-[#0a66c2] cursor-default select-none">
                      LinkedIn connections →
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="bg-white border-t border-gray-100 px-6 py-3 text-center">
          <p className="text-xs text-gray-400">+ 8 more matches in the full digest</p>
        </div>
      </div>
    </div>
  );
}

export default function HowItWorksPanel() {
  const [active, setActive] = useState(0);
  const [digestOpen, setDigestOpen] = useState(false);

  return (
    <>
      {digestOpen && <DigestModal onClose={() => setDigestOpen(false)} />}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {CARDS.map((card, i) => {
          const isActive = active === i;
          return (
            <div
              key={card.id}
              role="button"
              tabIndex={0}
              onClick={() => setActive(i)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") setActive(i);
              }}
              className={`cursor-pointer text-left rounded-xl p-5 border transition-all focus:outline-none ${
                isActive
                  ? "border-indigo-200 bg-white shadow-sm ring-1 ring-indigo-200"
                  : "border-gray-200 bg-white hover:border-gray-300 hover:shadow-sm"
              }`}
            >
              {/* Icon */}
              <div
                className={`inline-flex h-9 w-9 items-center justify-center rounded-lg ${
                  isActive ? "bg-indigo-100 text-indigo-600" : "bg-gray-100 text-gray-400"
                }`}
              >
                <card.Icon />
              </div>

              {/* Number */}
              <p className={`mt-3 text-xs font-bold ${isActive ? "text-indigo-600" : "text-gray-300"}`}>
                {card.num}
              </p>

              {/* Title */}
              <h3 className="mt-0.5 text-sm font-semibold text-gray-900 leading-snug">
                {card.title}
              </h3>

              {/* Subtitle */}
              {card.subtitle && (
                <p className={`mt-0.5 text-xs font-medium ${isActive ? "text-indigo-500" : "text-gray-400"}`}>
                  {card.subtitle}
                </p>
              )}

              {/* Description */}
              <p className="mt-2 text-xs text-gray-500 leading-relaxed">
                {card.description}
              </p>

              {/* Link */}
              {card.link && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setDigestOpen(true);
                  }}
                  className="mt-2 text-xs font-medium text-indigo-600 hover:text-indigo-800 transition-colors"
                >
                  {card.link}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
