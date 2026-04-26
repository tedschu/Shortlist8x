"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ScoreModal } from "@/components/setup/SetupScoreDonut";
import type { SetupScore } from "@/lib/setupScore";

type RunStatus = "idle" | "running" | "success" | "error";
type PanelView = "run" | "schedule";
type ScheduleCadence = "daily" | "daily_weekdays" | "weekly";
type ModalType = null | "unverified" | "rateLimit";

interface RunResult {
  digestId: number;
  scraped: number;
  filtered: number;
  scored: number;
  emailSent: boolean;
  emailError?: string;
  scrapeErrors: { company: string; error: string }[];
  scorerErrors: string[];
  companyStats?: { companyId: number; companyName: string; scraped: number; newJobs: number; warning?: string; error?: string }[];
}

interface ScheduleConfig {
  enabled: boolean;
  cadence: ScheduleCadence;
  hour: number;
}

const CADENCE_LABELS: Record<ScheduleCadence, string> = {
  daily: "Every day",
  daily_weekdays: "Weekdays only (Mon–Fri)",
  weekly: "Weekly (Mondays)",
};

const HOURS = Array.from({ length: 16 }, (_, i) => i + 6); // 6 AM – 9 PM

function hourLabel(h: number) {
  if (h === 0) return "12 AM";
  if (h === 12) return "12 PM";
  return h < 12 ? `${h} AM` : `${h - 12} PM`;
}

function scheduleDescription(s: ScheduleConfig) {
  if (!s.enabled) return "Not scheduled";
  return `${CADENCE_LABELS[s.cadence]} at ${hourLabel(s.hour)}`;
}

function Modal({ type, onClose }: { type: ModalType; onClose: () => void }) {
  if (!type) return null;

  const content =
    type === "unverified"
      ? {
          title: "Email verification required",
          body: "Please verify your email address before running the pipeline. Check your inbox for a verification link, or use the banner on this page to resend it.",
        }
      : {
          title: "Daily limit reached",
          body: "You've reached today's limit of 2 digests. This limit helps keep processing costs manageable for everyone. Your limit resets at midnight UTC — come back tomorrow to run again.",
        };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-base font-semibold text-gray-900">{content.title}</h3>
        <p className="mt-2 text-sm text-gray-600 leading-relaxed">{content.body}</p>
        <button
          onClick={onClose}
          className="mt-5 w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Got it
        </button>
      </div>
    </div>
  );
}

interface LastDigestInfo {
  id: number;
  ranAt: string;
  relevantJobs: number;
  totalScored: number;
}

export default function PipelinePanel({
  initialSchedule,
  companyCount,
  hasPreferences,
  setupScore,
  lastDigest,
}: {
  initialSchedule: ScheduleConfig;
  companyCount: number;
  hasPreferences: boolean;
  setupScore: SetupScore;
  lastDigest?: LastDigestInfo;
}) {
  const isNewUser = !lastDigest;
  const readyToSchedule = companyCount > 0 && hasPreferences;
  const [view, setView] = useState<PanelView>(
    initialSchedule.enabled || isNewUser ? "schedule" : "run"
  );
  const [scoreModalOpen, setScoreModalOpen] = useState(false);

  // Run Now state
  const [runStatus, setRunStatus] = useState<RunStatus>("idle");
  const [runError, setRunError] = useState<string | null>(null);
  const [result, setResult] = useState<RunResult | null>(null);
  const [modal, setModal] = useState<ModalType>(null);
  const router = useRouter();

  // Schedule state — open the form immediately for new users who are ready (have companies + prefs)
  const [schedule, setSchedule] = useState<ScheduleConfig>(initialSchedule);
  const [editing, setEditing] = useState(isNewUser && !initialSchedule.enabled && readyToSchedule);
  const [draft, setDraft] = useState<ScheduleConfig>(
    isNewUser && !initialSchedule.enabled && readyToSchedule
      ? { ...initialSchedule, enabled: true }
      : initialSchedule
  );
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  async function handleRun() {
    if (runStatus === "running") return;
    setRunStatus("running");
    setRunError(null);
    setResult(null);
    setModal(null);
    try {
      const res = await fetch("/api/pipeline/run", { method: "POST" });
      let data: Record<string, unknown>;
      try {
        data = await res.json();
      } catch {
        setRunStatus("error");
        setRunError("The server restarted during the pipeline run. Check the Digests page to see if it completed.");
        return;
      }
      if (!res.ok) {
        if (res.status === 403) {
          setRunStatus("idle");
          setModal("unverified");
        } else if (res.status === 429) {
          setRunStatus("idle");
          setModal("rateLimit");
        } else {
          setRunStatus("error");
          setRunError(typeof data.error === "string" ? data.error : "Pipeline failed");
        }
        return;
      }
      setRunStatus("success");
      setResult(data as unknown as RunResult);
      router.refresh();
    } catch (err) {
      setRunStatus("error");
      setRunError(String(err));
    }
  }

  async function handleSaveSchedule() {
    setSaving(true);
    setSaveError(null);
    try {
      const res = await fetch("/api/schedule", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSaveError(data.error ?? `HTTP ${res.status}`);
        return;
      }
      setSchedule(draft);
      setEditing(false);
    } catch (err) {
      setSaveError(String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Modal type={modal} onClose={() => setModal(null)} />
      {scoreModalOpen && <ScoreModal score={setupScore} onClose={() => setScoreModalOpen(false)} />}
      <div className={`rounded-lg p-6 shadow-sm ring-1 ring-black/5 ${isNewUser ? "bg-gray-50" : "bg-white"}`}>
        {/* Header + tabs */}
        <div className="flex items-center justify-between gap-4 mb-5">
          <div>
            <span className="inline-flex items-center rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-indigo-600 mb-3">
              Run a Digest
            </span>
            {isNewUser && (
              <p className="mt-1 text-sm text-gray-600 max-w-sm">
                {schedule.enabled ? (
                  <>
                    Your digest is scheduled — you can also{" "}
                    <button type="button" onClick={() => setView("run")} className="text-indigo-600 underline hover:text-indigo-800">run a one-off digest</button>{" "}
                    anytime.
                  </>
                ) : (
                  <>
                    Set a schedule to get a daily email with AI-ranked matches — or use{" "}
                    <button type="button" onClick={() => setView("run")} className="text-indigo-600 underline hover:text-indigo-800">Run Now</button>{" "}
                    to trigger a one-off digest anytime.
                  </>
                )}
              </p>
            )}
          </div>
          <div className="flex rounded-md border border-gray-200 overflow-hidden text-sm">
            <button
              onClick={() => setView("run")}
              className={`px-4 py-1.5 font-medium transition-colors ${
                view === "run"
                  ? isNewUser ? "bg-gray-200 text-gray-500" : "bg-indigo-600 text-white"
                  : "text-gray-400 hover:bg-gray-100"
              }`}
            >
              Run Now
            </button>
            <button
              onClick={() => setView("schedule")}
              className={`px-4 py-1.5 font-medium transition-colors border-l border-gray-200 inline-flex items-center gap-1.5 ${
                view === "schedule"
                  ? schedule.enabled
                    ? "bg-green-600 text-white"
                    : isNewUser
                      ? "bg-gray-200 text-gray-500"
                      : "bg-indigo-600 text-white"
                  : schedule.enabled
                    ? "text-green-700 hover:bg-green-50"
                    : "text-gray-400 hover:bg-gray-100"
              }`}
            >
              {schedule.enabled ? "Scheduled" : "Schedule"}
              {schedule.enabled && (
                <span className={`h-1.5 w-1.5 rounded-full ${view === "schedule" ? "bg-green-200" : "bg-green-500"}`} />
              )}
            </button>
          </div>
        </div>

        {/* ── Run Now ── */}
        {view === "run" && (
          <div>
            {(!companyCount || !hasPreferences) ? (
              <p className="text-sm text-gray-400 mb-4">
                Complete{" "}
                <a href="/companies" className="text-indigo-600 hover:underline">add target companies</a>
                {" "}and{" "}
                <a href="/preferences" className="text-indigo-600 hover:underline">set your preferences</a>
                {" "}above to enable.
              </p>
            ) : setupScore.total < 90 ? (
              <p className="text-sm text-gray-500 mb-4">
                Improve the relevance of your results by completing the{" "}
                <button
                  type="button"
                  onClick={() => setScoreModalOpen(true)}
                  className="text-indigo-600 hover:underline font-medium"
                >
                  setup score
                </button>{" "}steps.
              </p>
            ) : (
              <p className="text-sm text-gray-500 mb-4">
                Scrape all active companies, AI-rank new jobs, and send the digest email.
              </p>
            )}

            <button
              onClick={handleRun}
              disabled={runStatus === "running" || !companyCount || !hasPreferences}
              className={`rounded-lg px-5 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-50 ${
                runStatus === "running" || !companyCount || !hasPreferences
                  ? "bg-gray-400 cursor-not-allowed"
                  : "bg-indigo-600 hover:bg-indigo-700"
              }`}
            >
              {runStatus === "running" ? (
                <span className="flex items-center gap-2">
                  <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                  </svg>
                  Running…
                </span>
              ) : (
                "Run Now"
              )}
            </button>

            {runStatus === "success" && result && (
              <div className="mt-4 rounded-md bg-green-50 px-4 py-3 text-sm text-green-800 space-y-1">
                <p className="font-medium">
                  Done — Digest #{result.digestId} · {result.scraped} scraped ·{" "}
                  {result.filtered} filtered · {result.scored} scored ·{" "}
                  email {result.emailSent ? "sent ✓" : "not sent"}
                </p>
                {!result.emailSent && result.emailError && (
                  <p className="text-amber-700">
                    <span className="font-medium">Email error:</span> {result.emailError}
                  </p>
                )}
                {result.scrapeErrors.length > 0 && (
                  <div className="mt-2 border-t border-green-200 pt-2">
                    <p className="text-amber-700">
                      <span className="font-medium">{result.scrapeErrors.length} {result.scrapeErrors.length === 1 ? "company" : "companies"} couldn&apos;t be scraped this run.</span>{" "}
                      Our team has been notified.
                    </p>
                  </div>
                )}
                {result.scorerErrors.length > 0 && (
                  <div className="mt-2 border-t border-green-200 pt-2">
                    <p className="text-amber-700">
                      Some jobs couldn&apos;t be scored this run. Our team has been notified.
                    </p>
                  </div>
                )}
                {(() => {
                  const warned = (result.companyStats ?? []).filter((cs) => cs.warning && !cs.error);
                  if (warned.length === 0) return null;
                  // Group companies by warning message so each message appears once
                  const groups = new Map<string, string[]>();
                  for (const cs of warned) {
                    const msg = cs.warning!;
                    if (!groups.has(msg)) groups.set(msg, []);
                    groups.get(msg)!.push(cs.companyName);
                  }
                  return (
                    <div className="mt-2 space-y-2 border-t border-green-200 pt-2">
                      {Array.from(groups.entries()).map(([msg, names]) => (
                        <div key={msg}>
                          <p className="text-amber-700">{msg}</p>
                          <p className="text-amber-600 text-xs mt-0.5">
                            Affected: {names.join(", ")}
                          </p>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            )}

            {runStatus === "error" && runError && (
              <div className="mt-4 rounded-md bg-red-50 px-4 py-3 text-sm text-red-800">
                {runError}
              </div>
            )}
          </div>
        )}

        {/* ── Schedule ── */}
        {view === "schedule" && (
          <div>
            {(!companyCount || !hasPreferences) && (
              <p className="mb-4 text-sm text-gray-400">
                Add at least one company and set your preferences to enable scheduling.
              </p>
            )}
            {!editing ? (
              <div className="flex items-start justify-between gap-4">
                <p className="text-sm font-medium text-gray-800">
                  {scheduleDescription(schedule)}
                </p>
                <button
                  onClick={() => {
                    if (!companyCount || !hasPreferences) return;
                    setDraft(schedule);
                    setEditing(true);
                  }}
                  disabled={!companyCount || !hasPreferences}
                  className="shrink-0 text-sm text-indigo-600 hover:underline disabled:opacity-40 disabled:cursor-not-allowed disabled:no-underline"
                >
                  Edit
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Enable toggle */}
                <label className="flex items-center gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={draft.enabled}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, enabled: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="text-sm text-gray-700">Enable automatic scheduling</span>
                </label>

                {draft.enabled && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-gray-500 mb-1">
                        Cadence
                      </label>
                      <select
                        value={draft.cadence}
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            cadence: e.target.value as ScheduleCadence,
                          }))
                        }
                        className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="daily_weekdays">Weekdays only (Mon–Fri)</option>
                        <option value="daily">Every day</option>
                        <option value="weekly">Weekly (Mondays)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-gray-500 mb-1">
                        Time (UTC)
                      </label>
                      <select
                        value={draft.hour}
                        onChange={(e) =>
                          setDraft((d) => ({ ...d, hour: Number(e.target.value) }))
                        }
                        className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        {HOURS.map((h) => (
                          <option key={h} value={h}>
                            {hourLabel(h)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                {saveError && (
                  <p className="text-sm text-red-600">{saveError}</p>
                )}

                <div className="flex gap-2">
                  {isNewUser && !schedule.enabled ? (
                    <span className="spinning-border-pill">
                      <button
                        onClick={handleSaveSchedule}
                        disabled={saving || !readyToSchedule}
                        className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                      >
                        {saving ? "Saving…" : "Last step: Save schedule"}
                      </button>
                    </span>
                  ) : (
                    <button
                      onClick={handleSaveSchedule}
                      disabled={saving || (draft.enabled && !readyToSchedule)}
                      className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      {saving ? "Saving…" : "Save"}
                    </button>
                  )}
                  <button
                    onClick={() => setEditing(false)}
                    className="rounded-md border border-gray-300 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── Last digest footer ── */}
        {lastDigest && (
          <div className="mt-5 flex items-center justify-between gap-4 rounded-md bg-gray-50 px-4 py-3 text-sm border-t border-gray-100">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Most recent digest</p>
              <p className="text-gray-700 mt-0.5">
                {lastDigest.relevantJobs === 0
                  ? "No highly relevant jobs found"
                  : lastDigest.relevantJobs === 1
                  ? "1 relevant job found"
                  : `${lastDigest.relevantJobs} relevant jobs found`}
                <span className="text-gray-400 ml-1.5">· {lastDigest.totalScored} scored</span>
              </p>
              <p className="text-xs text-gray-400 mt-0.5">
                {new Date(lastDigest.ranAt).toLocaleDateString("en-US", {
                  month: "short", day: "numeric", year: "numeric",
                  hour: "numeric", minute: "2-digit",
                })}
              </p>
            </div>
            <a
              href={`/digests/${lastDigest.id}`}
              className="shrink-0 rounded-md border border-gray-200 px-3 py-1.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50 transition-colors"
            >
              View & Rate →
            </a>
          </div>
        )}
      </div>
    </>
  );
}
