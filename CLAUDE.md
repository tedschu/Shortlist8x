# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev          # Start Next.js dev server (localhost:3000)
npm run build        # Production build
npm run cron:run     # Manually trigger the daily digest pipeline
npx prisma migrate dev   # Apply schema changes and regenerate client
npx prisma studio    # Browse the database
npx tsc --noEmit     # Type-check without emitting (no test suite exists)
```

No test suite exists. Use `npx tsc --noEmit` to verify type correctness after changes.

## Architecture Overview

This is **Shortlist8x** — a job-tracking app that scrapes company ATSs, scores postings against a candidate profile, and emails a daily digest. It is a multi-user SaaS with a single primary user (admin).

### Data flow

```
Cron / "Run Now" button
  → POST /api/pipeline/run
    → runPipeline(userId, email)         [src/lib/pipeline/runPipeline.ts]
      1. Purge stale jobs (>2 weeks)
      2. Scrape all active companies      [src/lib/scrapers/index.ts → per-ATS scraper]
      3. Prefilter by title/category      [src/lib/pipeline/prefilter.ts]
      4. Title pre-screen (flash model)  [src/lib/pipeline/titlePrescreen.ts]
      5. Score with Gemini 3.1 Pro       [src/lib/pipeline/scorer.ts]
      6. Create Digest + DigestJob rows
      7. Send email digest               [src/lib/pipeline/emailDigest.ts]
```

### Key directories

| Path | Purpose |
|------|---------|
| `src/app/api/` | All API routes (Next.js App Router) |
| `src/lib/pipeline/` | Core pipeline: scrape → filter → score → email |
| `src/lib/scrapers/` | One file per ATS type (greenhouse, lever, ashby, workday, …) |
| `src/lib/agents/` | Scraper health monitoring agent |
| `src/lib/mcp/` | MCP server tools exposed at `/api/mcp` |
| `src/components/` | Shared React components organized by feature |
| `src/types/index.ts` | All shared TypeScript types |
| `src/lib/constants.ts` | Pipeline tunables and ATS type list |
| `cron/daily.ts` | CLI entry point for the scheduled pipeline run |
| `prisma/schema.prisma` | Single source of truth for the DB schema |

### Database patterns

- **Preferences arrays** (`targetRoles`, `keywords`, `seniorityLevels`, `targetLocations`, `excludedCategories`) are stored as JSON strings in Postgres. Always `JSON.parse()` when reading, `JSON.stringify()` when writing. `ParsedPreferences` in `src/types/index.ts` is the deserialized form.
- **`Digest.companyStats`** is also a JSON string (`CompanyStat[]`).
- **`DigestJob`** is the join table between a `Digest` and a `Job` — it holds the per-run `relevanceScore` and `claudeNote`, plus user `rating` (`"poor" | "ok" | "great"`).

### AI usage

| Model | Used for |
|-------|---------|
| Gemini 3.1 Pro (`openai` SDK via OpenAI-compatible endpoint) | Scoring jobs 0–10 in `scorer.ts` |
| Claude Sonnet (`@anthropic-ai/sdk`) | Generating `candidateProfile` and `learnedInsights` |
| Claude Haiku | Title pre-screening in `titlePrescreen.ts` |

### Authentication

NextAuth with JWT strategy. Two providers: Google OAuth (auto-creates user) and Credentials (email + bcrypt). The JWT token carries `userId` and `isAdmin`. All API routes call `getServerSession(authOptions)` and return 401 if no session. The `/api/mcp` route uses a separate static `MCP_API_KEY` (Bearer token) instead of NextAuth.

### MCP Server

`POST/GET/DELETE /api/mcp` — a deployed Streamable HTTP MCP server using `WebStandardStreamableHTTPServerTransport` (stateless mode for serverless compatibility). Auth via `Authorization: Bearer <MCP_API_KEY>`. User context resolved from `MCP_USER_EMAIL` env var. All 7 tools are registered in `src/lib/mcp/server.ts`.

### Adding a new scraper

1. Add a file `src/lib/scrapers/<atsname>.ts` that exports an async function returning `RawJob[]`.
2. Register it in `src/lib/scrapers/index.ts` `scrapeCompany()` switch.
3. Add the ATS type string to `ATS_TYPES` in `src/lib/constants.ts`.

## Design System

- **Primary color**: indigo (`indigo-600` buttons, `indigo-100/700` badges)
- **Cards**: `bg-white shadow-sm ring-1 ring-black/5 rounded-lg` — not `border border-gray-200`
- **Primary buttons**: `rounded-lg bg-indigo-600 hover:bg-indigo-700`
- **Page background**: `#F8F8FC` (set as `--background` in `globals.css`)
- **Nav**: `bg-[#0F0F1A]` dark, white text, `bg-white/10` active state
- **LinkedIn color** `#0a66c2` is intentional — do not change to indigo

## Environment Variables

Required in `.env.local`:

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | Postgres connection string |
| `NEXTAUTH_SECRET` | NextAuth JWT signing secret |
| `NEXTAUTH_URL` | App base URL |
| `ANTHROPIC_API_KEY` | Claude models (profile, insights, title pre-screen) |
| `GEMINI_API_KEY` | Gemini 3.1 Pro for job scoring |
| `RESEND_API_KEY` / `RESEND_FROM_EMAIL` | Transactional email |
| `DIGEST_TO_EMAIL` | Recipient for digest emails (used by cron) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth |
| `MCP_API_KEY` | Bearer token for `/api/mcp` |
| `MCP_USER_EMAIL` | User email the MCP server acts on behalf of |
| `MIN_RELEVANCE_SCORE` | Score threshold for digest inclusion (default: 6) |
| `MAX_DESCRIPTION_CHARS` | Max chars sent to scorer per job (default: 5000) |
| `CLAUDE_BATCH_SIZE` | Jobs per scoring batch (default: 50) |

## Rules

- **Never remove a page, route, or nav link without explicit permission.** Ask first.
- The `@/*` path alias maps to `src/*`. Use it for all internal imports in `src/`.
- Non-Next.js scripts (cron, future MCP stdio) use `tsconfig.cron.json` with `ts-node -r tsconfig-paths/register` to resolve `@/*` at runtime.
