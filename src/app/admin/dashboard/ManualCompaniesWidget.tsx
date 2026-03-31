"use client";

import { useState, useMemo } from "react";
import type { HealthAgentReport } from "@/lib/agents/scraperHealthAgent";

export interface ManualRow {
  slug: string;
  name: string;
  userCount: number;
  firstAdded: Date;
  lastScrapeWarning: string | null;
  consecutiveZeroRuns: number;
  lastScrapeCount: number | null;
  lastScrapedAt: Date | null;
  healthAgentCheckedAt: Date | null;
}

interface HealthState {
  status: "idle" | "checking" | "done";
  ok?: boolean;
  jobCount?: number;
  blocked?: boolean;
  error?: string;
}

interface RedetectState {
  status: "idle" | "detecting" | "done";
  result?: { atsType: string; slug: string; changed: boolean; updated: number };
  error?: string;
}

interface AgentState {
  status: "idle" | "running" | "done" | "error";
  report?: HealthAgentReport;
  error?: string;
}

type FilterKey = "all" | "zero-runs" | "warning" | "healthy";
type SortKey = "name" | "userCount" | "firstAdded" | "health" | "lastScrapedAt";

const PAGE_SIZE = 10;

function getHealthState(row: ManualRow): FilterKey {
  if (row.consecutiveZeroRuns >= 3) return "zero-runs";
  if (row.lastScrapeWarning) return "warning";
  if (row.lastScrapeCount !== null && row.lastScrapeCount > 0) return "healthy";
  return "all"; // never scraped — only shows in "All"
}

// Lower = worse (for sort ascending = worst first)
function healthPriority(row: ManualRow): number {
  const s = getHealthState(row);
  if (s === "zero-runs") return 0;
  if (s === "warning") return 1;
  if (s === "all") return 2; // never scraped
  return 3; // healthy
}

function relativeTime(date: Date | null | string): string {
  if (!date) return "—";
  const diff = Date.now() - new Date(date).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function shortUrl(slug: string): string {
  try {
    const u = new URL(slug.startsWith("http") ? slug : `https://${slug}`);
    return u.hostname + (u.pathname !== "/" ? u.pathname : "");
  } catch {
    return slug;
  }
}

function StatusDot({ state }: { state: FilterKey }) {
  const cls =
    state === "zero-runs" ? "bg-red-500" :
    state === "warning" ? "bg-amber-400" :
    state === "healthy" ? "bg-green-500" :
    "bg-gray-300";
  return <span className={`inline-block h-2 w-2 rounded-full shrink-0 ${cls}`} />;
}

function StatusCell({ row }: { row: ManualRow }) {
  const state = getHealthState(row);
  if (state === "zero-runs") {
    return (
      <div>
        <span className="inline-flex rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
          No results
        </span>
        <p className="mt-0.5 text-xs text-gray-400">{row.consecutiveZeroRuns} runs</p>
      </div>
    );
  }
  if (state === "warning") {
    return (
      <div>
        <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
          Scrape issue
        </span>
        <p className="mt-0.5 text-xs text-gray-400 truncate" title={row.lastScrapeWarning ?? ""}>
          {row.lastScrapeWarning}
        </p>
      </div>
    );
  }
  if (state === "healthy") {
    return (
      <span className="inline-flex rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
        Returning jobs
      </span>
    );
  }
  return <span className="text-xs text-gray-400">Never scraped</span>;
}

function LiveCheckResult({ h }: { h: HealthState }) {
  if (h.status === "idle") return null;
  if (h.status === "checking") return <p className="mt-0.5 text-xs text-gray-400">Checking…</p>;
  if (h.ok && (h.jobCount ?? 0) > 0)
    return <p className="mt-0.5 text-xs text-green-700 font-medium">✓ {h.jobCount} job{h.jobCount === 1 ? "" : "s"} found</p>;
  if (h.ok && h.jobCount === 0)
    return <p className="mt-0.5 text-xs text-amber-600">⚠ Page loads, no jobs</p>;
  if (h.blocked)
    return <p className="mt-0.5 text-xs text-red-600">✗ Blocked</p>;
  return <p className="mt-0.5 text-xs text-red-600 truncate" title={h.error}>✗ {h.error ?? "Error"}</p>;
}

function SortTh({
  label, col, sortKey, sortDir, onSort, align = "left",
}: {
  label: string; col: SortKey; sortKey: SortKey; sortDir: "asc" | "desc";
  onSort: (col: SortKey) => void; align?: "left" | "right";
}) {
  const active = sortKey === col;
  return (
    <th
      onClick={() => onSort(col)}
      className={`px-4 py-3 text-${align} text-xs font-semibold text-gray-500 uppercase tracking-wide cursor-pointer select-none whitespace-nowrap hover:bg-gray-100`}
    >
      <span className={`inline-flex items-center gap-1 ${align === "right" ? "justify-end w-full" : ""}`}>
        {label}
        <span className={`text-xs ${active ? "text-indigo-500" : "text-gray-300"}`}>
          {active ? (sortDir === "asc" ? "↑" : "↓") : "↕"}
        </span>
      </span>
    </th>
  );
}

export default function ManualCompaniesWidget({
  initialRows,
  lastAgentRunAt,
}: {
  initialRows: ManualRow[];
  lastAgentRunAt: string | null;
}) {
  const [rows, setRows] = useState(initialRows);
  const [liveHealth, setLiveHealth] = useState<Record<string, HealthState>>({});
  const [redetect, setRedetect] = useState<Record<string, RedetectState>>({});
  const [currentSlugs, setCurrentSlugs] = useState<Record<string, string>>({});
  const [checkingAll, setCheckingAll] = useState(false);
  const [agent, setAgent] = useState<AgentState>({ status: "idle" });
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterKey>("all");
  const [sortKey, setSortKey] = useState<SortKey>("firstAdded");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(0);
  const [showAgentInfo, setShowAgentInfo] = useState(false);

  const anyBusy = checkingAll || agent.status === "running";

  const lastAgentRun = lastAgentRunAt
    ? new Date(lastAgentRunAt).toLocaleDateString("en-US", { month: "numeric", day: "numeric" })
    : "Never";

  // Filter counts
  const zeroRunCount = rows.filter((r) => getHealthState(r) === "zero-runs").length;
  const warningCount = rows.filter((r) => getHealthState(r) === "warning").length;
  const healthyRowCount = rows.filter((r) => getHealthState(r) === "healthy").length;

  function handleSort(col: SortKey) {
    if (col === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(col);
      setSortDir(col === "health" ? "asc" : "desc");
    }
    setPage(0);
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const searched = q
      ? rows.filter((r) => r.name.toLowerCase().includes(q) || r.slug.toLowerCase().includes(q))
      : rows;
    if (activeFilter === "all") return searched;
    return searched.filter((r) => getHealthState(r) === activeFilter);
  }, [rows, activeFilter, search]);

  const sorted = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortKey) {
        case "name": return dir * a.name.localeCompare(b.name);
        case "userCount": return dir * (a.userCount - b.userCount);
        case "firstAdded": return dir * (new Date(a.firstAdded).getTime() - new Date(b.firstAdded).getTime());
        case "health": return dir * (healthPriority(a) - healthPriority(b));
        case "lastScrapedAt": {
          const ta = a.lastScrapedAt ? new Date(a.lastScrapedAt).getTime() : 0;
          const tb = b.lastScrapedAt ? new Date(b.lastScrapedAt).getTime() : 0;
          return dir * (ta - tb);
        }
        default: return 0;
      }
    });
  }, [filtered, sortKey, sortDir]);

  const totalPages = Math.ceil(sorted.length / PAGE_SIZE);
  const visible = sorted.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const from = sorted.length === 0 ? 0 : page * PAGE_SIZE + 1;
  const to = Math.min((page + 1) * PAGE_SIZE, sorted.length);

  function setRowHealth(slug: string, s: HealthState) {
    setLiveHealth((prev) => ({ ...prev, [slug]: s }));
  }

  function setRowRedetect(slug: string, s: RedetectState) {
    setRedetect((prev) => ({ ...prev, [slug]: s }));
  }

  async function checkHealth(slug: string) {
    setRowHealth(slug, { status: "checking" });
    try {
      const res = await fetch("/api/companies/test-slug", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ atsType: "manual", slug }),
      });
      const data = await res.json();
      setRowHealth(slug, { status: "done", ...data });
    } catch {
      setRowHealth(slug, { status: "done", ok: false, error: "Network error" });
    }
  }

  async function checkAllHealth() {
    setCheckingAll(true);
    for (const row of rows) await checkHealth(row.slug);
    setCheckingAll(false);
  }

  function startEdit(slug: string) { setEditingSlug(slug); setEditValue(slug); }
  function cancelEdit() { setEditingSlug(null); setEditValue(""); }

  async function saveEdit(oldSlug: string) {
    const newUrl = editValue.trim();
    if (!newUrl) { cancelEdit(); return; }
    cancelEdit();
    setRowRedetect(oldSlug, { status: "detecting" });
    try {
      const res = await fetch("/api/admin/redetect-manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: oldSlug, overrideUrl: newUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRowRedetect(oldSlug, { status: "done", error: data.error ?? "Failed" });
      } else {
        setRowRedetect(oldSlug, { status: "done", result: data });
        if (data.changed && data.slug && data.slug !== oldSlug) {
          setCurrentSlugs((prev) => ({ ...prev, [oldSlug]: data.slug }));
        }
      }
    } catch {
      setRowRedetect(oldSlug, { status: "done", error: "Network error" });
    }
  }

  async function redetectSlug(slug: string) {
    const effectiveSlug = currentSlugs[slug] ?? slug;
    setRowRedetect(slug, { status: "detecting" });
    try {
      const res = await fetch("/api/admin/redetect-manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: effectiveSlug }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRowRedetect(slug, { status: "done", error: data.error ?? "Failed" });
      } else {
        setRowRedetect(slug, { status: "done", result: data });
      }
    } catch {
      setRowRedetect(slug, { status: "done", error: "Network error" });
    }
  }

  async function runAgent() {
    setAgent({ status: "running" });
    try {
      const res = await fetch("/api/admin/run-health-agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "manual" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAgent({ status: "error", error: data.error ?? "Unknown error" });
      } else {
        const report = data as HealthAgentReport;
        setAgent({ status: "done", report });
        // Stamp healthAgentCheckedAt locally for Phase 3 companies so the
        // Agent column reflects the updated DB state without a page refresh
        const phase3Slugs = new Set(report.companies.filter((c) => c.phase === 3).map((c) => c.slug));
        if (phase3Slugs.size > 0) {
          const now = new Date();
          setRows((prev) => prev.map((r) => phase3Slugs.has(r.slug) ? { ...r, healthAgentCheckedAt: now } : r));
        }
      }
    } catch (err) {
      setAgent({ status: "error", error: String(err) });
    }
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
        No manual companies tracked yet.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Toolbar: filters left, actions right */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Filter tabs */}
        <div className="flex items-center gap-1.5">
          {([
            { key: "all" as FilterKey, label: "All", count: rows.length, dot: null },
            { key: "zero-runs" as FilterKey, label: "No results 3+ runs", count: zeroRunCount, dot: "bg-red-500" },
            { key: "warning" as FilterKey, label: "Scrape issue", count: warningCount, dot: "bg-amber-400" },
            { key: "healthy" as FilterKey, label: "Returning jobs", count: healthyRowCount, dot: "bg-green-500" },
          ]).map(({ key, label, count, dot }) => (
            <button
              key={key}
              onClick={() => { setActiveFilter(key); setPage(0); }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium transition-colors ${
                activeFilter === key
                  ? "bg-indigo-600 text-white"
                  : "bg-white ring-1 ring-black/10 text-gray-600 hover:bg-gray-50"
              }`}
            >
              {dot && <span className={`inline-block h-1.5 w-1.5 rounded-full ${dot}`} />}
              {label} <span className={activeFilter === key ? "text-indigo-200" : "text-gray-400"}>{count}</span>
            </button>
          ))}
        </div>

        {/* Action buttons + last run subtext */}
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-2">
            <button
              onClick={checkAllHealth}
              disabled={anyBusy}
              className="inline-flex items-center gap-1.5 rounded border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40"
            >
              <svg className="h-3 w-3" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path strokeLinecap="round" d="M13.5 8A5.5 5.5 0 1 1 8 2.5" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 2.5v3h-3" />
              </svg>
              {checkingAll ? "Checking…" : "Check all"}
            </button>
            <button
              onClick={runAgent}
              disabled={anyBusy}
              className="inline-flex items-center gap-1.5 rounded bg-gray-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-gray-700 disabled:opacity-40"
            >
              <span className="text-xs">▶</span>
              {agent.status === "running" ? "Running…" : "Run agent"}
            </button>
            <button
              onClick={() => setShowAgentInfo(true)}
              className="inline-flex items-center justify-center h-7 w-7 rounded border border-gray-300 bg-white text-gray-400 hover:text-gray-600 hover:bg-gray-50 text-xs font-medium"
              title="How the agent works"
            >
              ?
            </button>
          </div>
          <span className="text-[10px] text-gray-400">Last: {lastAgentRun}</span>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <svg className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" viewBox="0 0 20 20" fill="currentColor">
          <path fillRule="evenodd" d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z" clipRule="evenodd" />
        </svg>
        <input
          type="text"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(0); }}
          placeholder="Search by name or URL…"
          className="w-full rounded-md border border-gray-200 bg-white py-2 pl-8 pr-3 text-sm text-gray-800 placeholder-gray-400 shadow-sm focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
        />
        {search && (
          <button
            onClick={() => { setSearch(""); setPage(0); }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
          >
            <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
            </svg>
          </button>
        )}
      </div>

      {/* Agent results */}
      {(agent.status === "done" || agent.status === "error") && (
        <div className="rounded-lg border border-gray-200 bg-white p-4 text-xs space-y-3">
          <div className="flex items-center justify-between">
            <p className="font-medium text-gray-700">
              Agent results
              {agent.status === "done" && agent.report && (
                <span className="ml-2 font-normal text-gray-500">
                  — {agent.report.companies.length} checked,{" "}
                  {agent.report.totalFixed > 0
                    ? <span className="text-green-700">{agent.report.totalFixed} fixed</span>
                    : "0 fixed"}
                  {agent.report.phase1Fixed > 0 && <span className="text-gray-400"> (P1: {agent.report.phase1Fixed}</span>}
                  {agent.report.phase2Fixed > 0 && <span className="text-gray-400">{agent.report.phase1Fixed > 0 ? ", " : " ("}P2: {agent.report.phase2Fixed}</span>}
                  {agent.report.phase3Fixed > 0 && <span className="text-gray-400">{(agent.report.phase1Fixed > 0 || agent.report.phase2Fixed > 0) ? ", " : " ("}P3: {agent.report.phase3Fixed}</span>}
                  {agent.report.totalFixed > 0 && <span className="text-gray-400">)</span>}
                  {agent.report.totalNeedsReview > 0 && <span className="text-amber-700">, {agent.report.totalNeedsReview} need review</span>}
                </span>
              )}
            </p>
            <button onClick={() => setAgent({ status: "idle" })} className="text-gray-400 hover:text-gray-600">✕</button>
          </div>
          {agent.status === "error" && <p className="text-red-600">{agent.error}</p>}
          {agent.status === "done" && agent.report && (
            agent.report.companies.length === 0
              ? <p className="text-gray-500">No flagged companies to process.</p>
              : (
                <div className="divide-y divide-gray-100">
                  {agent.report.companies.map((c) => (
                    <div key={c.slug} className="py-2 flex items-start gap-3">
                      <span className={`shrink-0 font-semibold w-16 ${c.action === "updated" ? "text-green-700" : c.action === "empty_board" ? "text-gray-500" : "text-amber-700"}`}>
                        {c.action === "updated" ? "✓ Fixed" : c.action === "empty_board" ? "— Empty" : "⚠ Review"}
                      </span>
                      <span className="shrink-0 rounded bg-gray-100 px-1.5 py-0.5 text-gray-400 font-mono">P{c.phase}</span>
                      <div className="min-w-0">
                        <span className="font-medium text-gray-800">{c.name}</span>
                        {c.newAtsType && <span className="ml-2 text-gray-500">→ {c.newAtsType}/{c.newSlug}{c.usersAffected ? ` (${c.usersAffected} updated)` : ""}</span>}
                        <p className="text-gray-500 mt-0.5">{c.reasoning}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )
          )}
        </div>
      )}

      {/* Agent info modal */}
      {showAgentInfo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setShowAgentInfo(false)}>
          <div className="w-full max-w-lg rounded-xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <h3 className="text-sm font-semibold text-gray-900">How the agent works</h3>
              <button onClick={() => setShowAgentInfo(false)} className="text-gray-400 hover:text-gray-600 text-lg leading-none">✕</button>
            </div>
            <div className="px-5 py-4 space-y-4 text-sm text-gray-700">
              <p className="text-gray-500 text-xs">Runs on any manual company flagged by 3+ consecutive zero-result runs or a scrape warning. Phases run in order — a company exits as soon as it&apos;s resolved.</p>
              <div className="space-y-3">
                <div className="flex gap-3">
                  <span className="shrink-0 rounded bg-gray-100 px-1.5 py-0.5 text-xs font-mono text-gray-500 self-start">P1</span>
                  <div>
                    <p className="font-medium text-gray-800">Re-detect <span className="font-normal text-gray-400 text-xs ml-1">— all flagged</span></p>
                    <p className="text-xs text-gray-500 mt-0.5">Checks every flagged URL against existing ATS scrapers. If a match is found and the board has active jobs, the company is upgraded automatically. Free and instant.</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <span className="shrink-0 rounded bg-gray-100 px-1.5 py-0.5 text-xs font-mono text-gray-500 self-start">P2</span>
                  <div>
                    <p className="font-medium text-gray-800">AI search <span className="font-normal text-gray-400 text-xs ml-1">— remaining after P1</span></p>
                    <p className="text-xs text-gray-500 mt-0.5">Sends unresolved companies to Gemini with Google Search grounding to find a working ATS board. Each suggestion is verified before updating.</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <span className="shrink-0 rounded bg-gray-100 px-1.5 py-0.5 text-xs font-mono text-gray-500 self-start">P3</span>
                  <div>
                    <p className="font-medium text-gray-800">Deep investigation <span className="font-normal text-gray-400 text-xs ml-1">— new companies only, max 5</span></p>
                    <p className="text-xs text-gray-500 mt-0.5">For companies never previously investigated, Claude uses web search to find the current careers page and identify the ATS. After running, the company is stamped and won&apos;t go through P3 again.</p>
                  </div>
                </div>
              </div>
              <div className="border-t border-gray-100 pt-3 space-y-1 text-xs text-gray-500">
                <p><span className="font-medium text-gray-700">Daily at 8 AM UTC</span> — P1→P2→P3, new flagged companies only</p>
                <p><span className="font-medium text-gray-700">1st of month at 6 AM UTC</span> — P1→P2, all flagged companies</p>
                <p><span className="font-medium text-gray-700">Manual</span> — All phases on all flagged companies</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-black/5">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>
                <SortTh label="Company" col="name" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                <SortTh label="Status" col="health" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                <SortTh label="Users" col="userCount" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} align="right" />
                <SortTh label="First added" col="firstAdded" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                <SortTh label="Last run" col="lastScrapedAt" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap">Agent</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {visible.map((row) => {
                const h = liveHealth[row.slug] ?? { status: "idle" };
                const rd = redetect[row.slug];
                const state = getHealthState(row);
                return (
                  <tr key={row.slug} className="hover:bg-gray-50">
                    {/* Company */}
                    <td className="px-4 py-3 max-w-xs">
                      <div className="flex items-start gap-2">
                        <StatusDot state={state} />
                        <div className="min-w-0">
                          <p className="font-medium text-gray-900 text-sm truncate" title={row.name}>{row.name}</p>
                          {editingSlug === row.slug ? (
                            <div className="flex items-center gap-1 mt-0.5">
                              <input
                                type="text"
                                value={editValue}
                                onChange={(e) => setEditValue(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") saveEdit(row.slug);
                                  if (e.key === "Escape") cancelEdit();
                                }}
                                className="w-44 rounded border border-indigo-300 px-1.5 py-0.5 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                autoFocus
                              />
                              <button onClick={() => saveEdit(row.slug)} className="text-indigo-600 hover:text-indigo-800 text-xs font-medium">Save</button>
                              <button onClick={cancelEdit} className="text-gray-400 hover:text-gray-600 text-xs">✕</button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1 mt-0.5">
                              <span className="font-mono text-xs text-gray-400 truncate" title={row.slug}>{shortUrl(row.slug)}</span>
                              <button onClick={() => startEdit(row.slug)} className="shrink-0 text-gray-300 hover:text-gray-500 text-xs" title="Edit URL">✎</button>
                            </div>
                          )}
                          {rd?.status === "done" && rd.result?.changed && (
                            <p className="mt-0.5 text-xs text-green-700 font-medium">
                              → {rd.result.atsType} · {rd.result.slug !== row.slug ? rd.result.slug : "✓"}
                              {rd.result.updated > 0 && <span className="ml-1 text-gray-400">({rd.result.updated} updated)</span>}
                            </p>
                          )}
                          {rd?.status === "done" && rd.result && !rd.result.changed && (
                            <p className="mt-0.5 text-xs text-gray-400">Still manual</p>
                          )}
                          {rd?.status === "done" && rd.error && (
                            <p className="mt-0.5 text-xs text-red-600">{rd.error}</p>
                          )}
                          {rd?.status === "detecting" && (
                            <p className="mt-0.5 text-xs text-gray-400">Detecting…</p>
                          )}
                        </div>
                      </div>
                    </td>
                    {/* Status */}
                    <td className="px-4 py-3 w-44 max-w-[11rem]">
                      <StatusCell row={row} />
                      <LiveCheckResult h={h} />
                    </td>
                    {/* Users */}
                    <td className="px-4 py-3 text-right">
                      <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
                        {row.userCount}
                      </span>
                    </td>
                    {/* First added */}
                    <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                      {new Date(row.firstAdded).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    </td>
                    {/* Last run */}
                    <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                      {relativeTime(row.lastScrapedAt)}
                    </td>
                    {/* Agent status */}
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      {(() => {
                        const flagged = row.consecutiveZeroRuns >= 3 || !!row.lastScrapeWarning;
                        if (!flagged) return <span className="text-gray-300">—</span>;
                        if (!row.healthAgentCheckedAt) return (
                          <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">Queued</span>
                        );
                        return (
                          <span
                            className="inline-flex rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-500 cursor-default"
                            title={`Last checked ${new Date(row.healthAgentCheckedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`}
                          >
                            Checked
                          </span>
                        );
                      })()}
                    </td>
                    {/* Actions */}
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => checkHealth(row.slug)}
                          disabled={h.status === "checking" || anyBusy}
                          className="rounded border border-gray-300 px-2.5 py-1 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40"
                        >
                          {h.status === "checking" ? "…" : "Check"}
                        </button>
                        <button
                          onClick={() => redetectSlug(row.slug)}
                          disabled={rd?.status === "detecting" || anyBusy}
                          className="rounded border border-gray-300 px-2.5 py-1 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40"
                        >
                          {rd?.status === "detecting" ? "…" : "Re-detect"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {sorted.length > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-gray-100 px-4 py-3 text-xs text-gray-500">
            <span>Showing {from}–{to} of {sorted.length}</span>
            <div className="flex gap-1.5">
              <button
                onClick={() => setPage((p) => p - 1)}
                disabled={page === 0}
                className="rounded border border-gray-300 px-2.5 py-1 font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                onClick={() => setPage((p) => p + 1)}
                disabled={page >= totalPages - 1}
                className="rounded border border-gray-300 px-2.5 py-1 font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
