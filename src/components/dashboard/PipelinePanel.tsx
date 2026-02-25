"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type RunStatus = "idle" | "running" | "success" | "error";
type PanelView = "run" | "schedule";
type ScheduleCadence = "daily" | "daily_weekdays" | "weekly";

interface RunResult {
  digestId: number;
  scraped: number;
  filtered: number;
  scored: number;
  emailSent: boolean;
  emailError?: string;
  scrapeErrors: { company: string; error: string }[];
  scorerErrors: string[];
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

export default function PipelinePanel({
  initialSchedule,
}: {
  initialSchedule: ScheduleConfig;
}) {
  const [view, setView] = useState<PanelView>("run");

  // Run Now state
  const [runStatus, setRunStatus] = useState<RunStatus>("idle");
  const [runError, setRunError] = useState<string | null>(null);
  const [result, setResult] = useState<RunResult | null>(null);
  const router = useRouter();

  // Schedule state
  const [schedule, setSchedule] = useState<ScheduleConfig>(initialSchedule);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ScheduleConfig>(initialSchedule);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  async function handleRun() {
    if (runStatus === "running") return;
    setRunStatus("running");
    setRunError(null);
    setResult(null);
    try {
      const res = await fetch("/api/pipeline/run", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setRunStatus("error");
        setRunError(data.error ?? "Pipeline failed");
        return;
      }
      setRunStatus("success");
      setResult(data);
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
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
      {/* Header + tabs */}
      <div className="flex items-center justify-between gap-4 mb-5">
        <h2 className="text-base font-semibold text-gray-900">Pipeline</h2>
        <div className="flex rounded-md border border-gray-200 overflow-hidden text-sm">
          <button
            onClick={() => setView("run")}
            className={`px-4 py-1.5 font-medium transition-colors ${
              view === "run"
                ? "bg-gray-900 text-white"
                : "text-gray-600 hover:bg-gray-50"
            }`}
          >
            Run Now
          </button>
          <button
            onClick={() => setView("schedule")}
            className={`px-4 py-1.5 font-medium transition-colors border-l border-gray-200 ${
              view === "schedule"
                ? "bg-gray-900 text-white"
                : "text-gray-600 hover:bg-gray-50"
            }`}
          >
            Schedule
          </button>
        </div>
      </div>

      {/* ── Run Now ── */}
      {view === "run" && (
        <div>
          <p className="text-sm text-gray-500 mb-4">
            Scrape all active companies, AI-rank new jobs, and send the digest email.
          </p>
          <button
            onClick={handleRun}
            disabled={runStatus === "running"}
            className={`rounded-md px-5 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-50 ${
              runStatus === "running"
                ? "bg-gray-400 cursor-not-allowed"
                : "bg-blue-600 hover:bg-blue-700"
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
                <div className="mt-2 space-y-1 border-t border-green-200 pt-2">
                  <p className="font-medium text-amber-700">
                    Scrape errors ({result.scrapeErrors.length}):
                  </p>
                  {result.scrapeErrors.map(({ company, error: err }) => (
                    <p key={company} className="text-amber-700">
                      <span className="font-medium">{company}:</span> {err}
                    </p>
                  ))}
                </div>
              )}
              {result.scorerErrors.length > 0 && (
                <div className="mt-2 space-y-1 border-t border-green-200 pt-2">
                  <p className="font-medium text-amber-700">
                    Scorer errors ({result.scorerErrors.length}):
                  </p>
                  {result.scorerErrors.map((err, i) => (
                    <p key={i} className="text-amber-700">{err}</p>
                  ))}
                </div>
              )}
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
          {!editing ? (
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-gray-800">
                  {scheduleDescription(schedule)}
                </p>
                <p className="text-xs text-gray-400 mt-1">
                  Runs automatically while the Next.js server is running.
                </p>
              </div>
              <button
                onClick={() => {
                  setDraft(schedule);
                  setEditing(true);
                }}
                className="shrink-0 text-sm text-blue-600 hover:underline"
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
                  className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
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
                      className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="daily_weekdays">Weekdays only (Mon–Fri)</option>
                      <option value="daily">Every day</option>
                      <option value="weekly">Weekly (Mondays)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-500 mb-1">
                      Time (your server&apos;s local time)
                    </label>
                    <select
                      value={draft.hour}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, hour: Number(e.target.value) }))
                      }
                      className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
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
                <button
                  onClick={handleSaveSchedule}
                  disabled={saving}
                  className="rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving ? "Saving…" : "Save"}
                </button>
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
    </div>
  );
}
