"use client";

import { useState } from "react";
import RatingButtons from "@/components/digests/RatingButtons";

interface DigestJobRef {
  id: number;
  digestId: number;
  rating: string | null;
  ratingNote: string | null;
}

interface Job {
  id: number;
  title: string;
  location: string | null;
  firstSeenAt: Date;
  relevanceScore: number | null;
  claudeNote: string | null;
  url: string;
  company: { id: number; name: string };
  digestJobs: DigestJobRef[];
}

function formatFound(date: Date): string {
  const d = new Date(date);
  if (isNaN(d.getTime())) return "—";
  const diffDays = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (diffDays === 0) return "today";
  if (diffDays === 1) return "yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function linkedInConnectionsUrl(companyName: string): string {
  return `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(companyName)}&network=%5B%22F%22%2C%22S%22%5D`;
}

function ScoreBadge({ score }: { score: number | null }) {
  if (score === null) return <span className="text-gray-300 text-xs">—</span>;
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-bold ${
        score >= 8
          ? "bg-green-100 text-green-700"
          : score >= 6
          ? "bg-indigo-100 text-indigo-700"
          : "bg-gray-100 text-gray-500"
      }`}
    >
      {score}/10
    </span>
  );
}

export default function JobsTable({ jobs }: { jobs: Job[] }) {
  const [expanded, setExpanded] = useState<Set<number>>(new Set());

  function toggle(id: number) {
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  return (
    <>
      {/* ── Mobile / medium card list (hidden on xl+) ── */}
      <div className="xl:hidden space-y-3">
        {jobs.map((job) => {
          const isExpanded = expanded.has(job.id);
          const dj = job.digestJobs[0];
          return (
            <div key={job.id} className="rounded-lg bg-white p-4 shadow-sm ring-1 ring-black/5 space-y-2">
              <div className="flex items-start gap-2">
                <ScoreBadge score={job.relevanceScore} />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-gray-900 leading-snug">{job.title}</p>
                  <p className="text-sm text-gray-500">
                    {job.company.name}
                    {job.location ? ` · ${job.location}` : ""}
                  </p>
                </div>
                <span className="text-xs text-gray-400 whitespace-nowrap shrink-0">
                  {formatFound(job.firstSeenAt)}
                </span>
              </div>

              {job.claudeNote && (
                <button
                  onClick={() => toggle(job.id)}
                  className="text-left text-xs text-gray-500 hover:text-gray-800 italic w-full"
                >
                  {isExpanded
                    ? job.claudeNote
                    : <span className="block truncate">{job.claudeNote}</span>
                  }
                </button>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-col gap-1">
                  <a
                    href={job.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-indigo-600 hover:underline whitespace-nowrap"
                  >
                    View job →
                  </a>
                  <a
                    href={linkedInConnectionsUrl(job.company.name)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-[#0a66c2] hover:underline whitespace-nowrap"
                  >
                    LinkedIn connections →
                  </a>
                </div>
                {dj ? (
                  <RatingButtons
                    digestId={dj.digestId}
                    jobId={job.id}
                    initialRating={dj.rating}
                    initialRatingNote={dj.ratingNote}
                  />
                ) : (
                  <span className="text-xs text-gray-300">unscored</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Desktop table (xl+ only, scrolls horizontally if needed) ── */}
      <div className="hidden xl:block overflow-x-auto rounded-lg shadow-sm ring-1 ring-black/5">
        <table className="min-w-full divide-y divide-gray-200 text-sm bg-white">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left font-medium text-gray-500">Score</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500">Title</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500">Company</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500">Location</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500">Found</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500">Note</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500">Rating</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {jobs.map((job) => {
              const isExpanded = expanded.has(job.id);
              const dj = job.digestJobs[0];
              return (
                <tr key={job.id} className="hover:bg-gray-50 align-top">
                  <td className="px-4 py-3">
                    <ScoreBadge score={job.relevanceScore} />
                  </td>
                  <td className="px-4 py-3 font-medium text-gray-900">
                    {job.title}
                  </td>
                  <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{job.company.name}</td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{job.location ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">
                    {formatFound(job.firstSeenAt)}
                  </td>
                  <td className="px-4 py-3 text-xs max-w-[280px]">
                    {job.claudeNote ? (
                      <button
                        onClick={() => toggle(job.id)}
                        className="text-left text-gray-500 hover:text-gray-800 italic w-full"
                      >
                        {isExpanded ? (
                          <span>{job.claudeNote}</span>
                        ) : (
                          <span className="block truncate">{job.claudeNote}</span>
                        )}
                      </button>
                    ) : (
                      <span className="text-gray-300">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {dj ? (
                      <RatingButtons
                        digestId={dj.digestId}
                        jobId={job.id}
                        initialRating={dj.rating}
                        initialRatingNote={dj.ratingNote}
                      />
                    ) : (
                      <span className="text-gray-300 text-xs">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-1">
                      <a
                        href={job.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-indigo-600 hover:underline text-xs whitespace-nowrap"
                      >
                        View →
                      </a>
                      <a
                        href={linkedInConnectionsUrl(job.company.name)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-[#0a66c2] hover:underline whitespace-nowrap"
                      >
                        LinkedIn →
                      </a>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
