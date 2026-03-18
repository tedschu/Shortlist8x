"use client";

import { useState } from "react";

const PREVIEW_JOBS = [
  {
    title: "GTM Engineer",
    company: "Mercury",
    location: "Austin · Chicago · NYC",
    score: 10,
    assessment:
      "Exceptional fit; matches target role and 'GREAT' ratings for GTM-focused positions.",
    connections: 3,
  },
  {
    title: "Forward Deployment Engineer",
    company: "Toast",
    location: "Remote, USA",
    score: 9,
    assessment: "Strong match; bridges engineering and go-to-market teams.",
    connections: null,
  },
  {
    title: "Product Strategy & Ops",
    company: "Stripe",
    location: "NYC · SF · Remote",
    score: 9,
    assessment:
      "Excellent fit; mirrors experience in product strategy and GTM operations.",
    connections: 1,
  },
];

const MODAL_JOBS = [
  ...PREVIEW_JOBS,
  {
    title: "Senior PM, GTM Revenue",
    company: "Toast",
    location: "Remote, USA",
    score: 8,
    assessment:
      "Very strong alignment with candidate's background in revenue-focused product management.",
    connections: null,
  },
  {
    title: "Product Enablement Coordinator",
    company: "Transcend",
    location: "Remote (United States)",
    score: 8,
    assessment:
      "Strong match for building scalable learning experiences; candidate previously architected an internal agency learning platform and led Google product training.",
    connections: null,
  },
  {
    title: "Manager, AI Operations & Evaluation",
    company: "Chime",
    location: "Remote",
    score: 7,
    assessment:
      "Strong alignment with AI product strategy and recent hands-on AI development, though the role leans more into operational governance than GTM.",
    connections: null,
  },
  {
    title: "Support Engineer (CX)",
    company: "Transcend",
    location: "Remote (United States)",
    score: 7,
    assessment:
      "Strong technical troubleshooting skills and customer-facing experience; however, the candidate's seniority might make this a 'down-level' fit.",
    connections: null,
  },
];

function scoreBadgeClass(score: number) {
  if (score >= 10) return "bg-green-500 text-white";
  if (score >= 9) return "bg-green-400 text-white";
  if (score >= 8) return "bg-amber-400 text-white";
  return "bg-gray-400 text-white";
}

function DigestModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl overflow-hidden shadow-2xl ring-1 ring-white/20"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#070710] px-6 py-4">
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
        <div className="bg-gray-50 border-b border-gray-200 px-6 py-2.5">
          <p className="text-xs text-gray-500">
            <span className="font-semibold text-gray-700">12 relevant jobs</span>
            {" · "}1,622 scraped across 22 companies{" · "}674 pre-filtered{" · "}50 AI-scored
          </p>
        </div>
        {/* Company suggestions — shown periodically in real digests */}
        <div className="border-b border-indigo-100 bg-indigo-50 px-6 py-4">
          <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-indigo-500">
            Companies you might also want to track
          </p>
          <div className="space-y-2">
            {[
              { name: "Rippling", reason: "fast-growing GTM org with strong product-led growth motion" },
              { name: "Glean", reason: "AI-native enterprise search, actively hiring for GTM and deployment roles" },
              { name: "Retool", reason: "developer-tooling company with a large GTM and solutions team" },
            ].map((s) => (
              <div key={s.name} className="min-w-0">
                <span className="text-xs font-semibold text-gray-800">{s.name}</span>
                <span className="text-xs text-gray-500"> — {s.reason}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between gap-4">
            <p className="text-xs text-indigo-400">Based on your current list — adding them catches more roles &amp; boosts your setup score</p>
            <span className="shrink-0 rounded-full border border-indigo-300 bg-white px-3 py-1 text-xs font-medium text-indigo-600 cursor-default whitespace-nowrap">
              + Add to my list
            </span>
          </div>
        </div>

        <div className="bg-white divide-y divide-gray-100 max-h-[55vh] overflow-y-auto">
          {MODAL_JOBS.map((job, i) => (
            <div key={i} className="px-6 py-4">
              {/* Title row with score + found date */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={`mt-0.5 shrink-0 rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${scoreBadgeClass(job.score)}`}
                  >
                    {job.score}/10
                  </span>
                  <p className="text-sm font-semibold text-gray-900">{job.title}</p>
                </div>
                <span className="shrink-0 text-xs text-gray-400 whitespace-nowrap">found Feb 27</span>
              </div>
              {/* Company + location */}
              <p className="mt-1 text-xs text-gray-500 pl-[calc(2rem+12px)]">
                {job.company} · {job.location}
              </p>
              {/* Assessment */}
              <p className="mt-1.5 text-xs text-gray-500 leading-relaxed italic pl-[calc(2rem+12px)]">
                {job.assessment}
              </p>
              {/* Actions + rating */}
              <div className="mt-2.5 pl-[calc(2rem+12px)] flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center rounded-full border border-gray-200 px-3 py-1 text-xs text-gray-600">
                    View job →
                  </span>
                  <span className="inline-flex items-center rounded-full border border-[#0a66c2]/30 px-3 py-1 text-xs text-[#0a66c2]">
                    LinkedIn connections →
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-gray-400">Rate:</span>
                  {["Poor", "OK", "Great"].map((label) => (
                    <span key={label} className="rounded border border-gray-300 px-2 py-0.5 text-xs text-gray-500 cursor-default">
                      {label}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="bg-white border-t border-gray-100 px-6 py-3 text-center">
          <p className="text-xs text-gray-400">+ 8 more matches in the full digest</p>
        </div>
      </div>
    </div>
  );
}

export default function SampleDigestBanner() {
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <>
      {modalOpen && <DigestModal onClose={() => setModalOpen(false)} />}

      <div className="rounded-xl p-5 sm:p-7" style={{ background: "radial-gradient(ellipse at 70% 0%, #2d1f5e 0%, #0F0F1A 55%)" }}>
        {/* Header */}
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <p className="pb-2.5 text-xs font-semibold uppercase tracking-widest text-indigo-400">
              Here&apos;s what you&apos;ll get
            </p>
            <h3 className="mt-1 text-lg font-bold text-white leading-snug">
              An example daily digest
            </h3>
            <p className="mt-1 text-sm text-white/65">
              12 relevant jobs · scraped from 22 companies · AI-scored against your profile
            </p>
          </div>
          <button
            onClick={() => setModalOpen(true)}
            className="shrink-0 text-xs font-medium text-indigo-400 hover:text-indigo-300 transition-colors whitespace-nowrap mt-1"
          >
            See full digest →
          </button>
        </div>

        {/* Job cards */}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {PREVIEW_JOBS.map((job, i) => (
            <div
              key={i}
              className="rounded-lg bg-white/10 border border-white/15 p-4 space-y-2"
            >
              {/* Score + title */}
              <div className="flex items-start gap-2">
                <span
                  className={`shrink-0 rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums ${scoreBadgeClass(job.score)}`}
                >
                  {job.score}/10
                </span>
              </div>
              <p className="text-sm font-semibold text-white leading-snug">{job.title}</p>
              <p className="text-xs text-white/50">
                {job.company} · {job.location}
              </p>
              <p className="text-xs text-white/40 italic leading-relaxed">
                &ldquo;{job.assessment}&rdquo;
              </p>

              {/* Connection chip */}
              {job.connections !== null && (
                <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/20 px-2.5 py-1">
                  <svg className="h-3 w-3 text-indigo-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
                  </svg>
                  <span className="text-xs text-indigo-300">
                    {job.connections} connection{job.connections !== 1 ? "s" : ""} at {job.company}
                  </span>
                </div>
              )}

              {/* Buttons */}
              <div className="flex items-center gap-2 pt-0.5">
                <span className="inline-flex items-center rounded-full border border-white/20 px-2.5 py-0.5 text-xs text-white/60">
                  View job →
                </span>
                <span className="inline-flex items-center rounded-full border border-[#0a66c2]/40 px-2.5 py-0.5 text-xs text-[#4d9cd4]">
                  LinkedIn →
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="mt-5 flex items-center justify-between">
          <p className="text-sm font-medium text-white/55">+ 8 more matches in the full digest</p>
          <p className="text-xs text-white/45">Based on a real user&apos;s shortlist</p>
        </div>
      </div>
    </>
  );
}
