/**
 * Daily digest cron script.
 *
 * Run manually:
 *   npx ts-node --project tsconfig.cron.json cron/daily.ts
 *
 * Schedule with macOS launchd (recommended for local use):
 *   See README.md for setup instructions.
 */

import path from "path";
import dotenv from "dotenv";

// Load .env.local (Next.js convention) so DATABASE_URL etc. are available
dotenv.config({ path: path.resolve(__dirname, "../.env.local") });
dotenv.config({ path: path.resolve(__dirname, "../.env") });

// Must import after env is loaded
import { runPipeline } from "../src/lib/pipeline/runPipeline";

async function main() {
  console.log(`[cron] Starting daily digest at ${new Date().toISOString()}`);
  try {
    const userId = process.env.SEED_USER_ID ?? "cld_ted_seed_001";
    const userEmail = process.env.DIGEST_TO_EMAIL ?? "";
    if (!userEmail) throw new Error("DIGEST_TO_EMAIL not set");
    const result = await runPipeline(userId, userEmail);
    console.log(
      `[cron] Pipeline complete. Digest #${result.digestId} — ` +
      `${result.scraped} scraped, ${result.filtered} filtered, ` +
      `${result.scored} scored, email ${result.emailSent ? "sent" : "not sent"}`
    );
    if (result.scrapeErrors.length > 0) {
      console.warn("[cron] Scrape errors:", result.scrapeErrors);
    }
    process.exit(0);
  } catch (err) {
    console.error("[cron] Pipeline failed:", err);
    process.exit(1);
  }
}

main();
