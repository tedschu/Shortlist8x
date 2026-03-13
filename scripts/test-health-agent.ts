/**
 * Test the scraper health agent end-to-end.
 *
 * Usage:
 *   npx ts-node --project tsconfig.cron.json -r tsconfig-paths/register scripts/test-health-agent.ts [slug]
 *
 * If a slug is provided it will be used. Otherwise the script picks the first
 * active company from the DB. The company's consecutiveZeroRuns is temporarily
 * set to 3, the agent runs, then the original value is restored.
 *
 * Pass --send-email to also send the health alert email.
 */

// Load .env.local before anything else
import { readFileSync } from "fs";
import { resolve } from "path";
const envPath = resolve(__dirname, "../.env.local");
for (const line of readFileSync(envPath, "utf-8").split("\n")) {
  const idx = line.indexOf("=");
  if (idx < 0) continue;
  const key = line.slice(0, idx).trim();
  const val = line.slice(idx + 1).trim().replace(/^"|"$/g, "");
  if (key && !process.env[key]) process.env[key] = val;
}

import { prisma } from "@/lib/prisma";
import { runScraperHealthAgent, ZERO_RUN_THRESHOLD } from "@/lib/agents/scraperHealthAgent";
import { sendHealthAlertEmail } from "@/lib/email/sendHealthAlertEmail";

const args = process.argv.slice(2);
const targetSlug = args.find((a) => !a.startsWith("--"));
const sendEmail = args.includes("--send-email");

async function main() {
  // ── 1. Find the company to test ──────────────────────────────────────────
  // Default to a manual company — the agent only targets manual ATS types
  const company = targetSlug
    ? await prisma.company.findFirst({ where: { slug: targetSlug, isActive: true } })
    : await prisma.company.findFirst({ where: { isActive: true, atsType: "manual" }, orderBy: { createdAt: "asc" } });

  if (!company) {
    console.error("No company found. Pass a slug as the first argument, or ensure the DB has active companies.");
    process.exit(1);
  }

  console.log(`\n${"═".repeat(60)}`);
  console.log(`  Health agent test`);
  console.log(`${"═".repeat(60)}`);
  console.log(`  Company  : ${company.name}`);
  console.log(`  ATS      : ${company.atsType}`);
  console.log(`  Slug     : ${company.slug}`);
  console.log(`  Zero runs: ${company.consecutiveZeroRuns} (current)`);
  console.log(`${"═".repeat(60)}\n`);

  const originalZeroRuns = company.consecutiveZeroRuns;
  const originalCheckedAt = company.healthAgentCheckedAt;
  const originalAtsType = company.atsType;
  const originalSlug = company.slug;

  // ── 2. Set up test state ─────────────────────────────────────────────────
  console.log(`Setting consecutiveZeroRuns = ${ZERO_RUN_THRESHOLD} and clearing healthAgentCheckedAt…`);
  await prisma.company.update({
    where: { id: company.id },
    data: { consecutiveZeroRuns: ZERO_RUN_THRESHOLD, healthAgentCheckedAt: null },
  });

  // ── 3. Run the agent ─────────────────────────────────────────────────────
  console.log("\nRunning health agent…\n");
  let report;
  try {
    report = await runScraperHealthAgent();
  } finally {
    // ── 4. Restore original state ────────────────────────────────────────
    console.log("\nRestoring original DB state…");
    await prisma.company.update({
      where: { id: company.id },
      data: {
        atsType: originalAtsType,
        slug: originalSlug,
        consecutiveZeroRuns: originalZeroRuns,
        healthAgentCheckedAt: originalCheckedAt,
      },
    });
  }

  // ── 5. Print report ──────────────────────────────────────────────────────
  console.log(`\n${"═".repeat(60)}`);
  console.log(`  Agent report`);
  console.log(`${"═".repeat(60)}`);
  console.log(`  Companies checked : ${report.companies.length}`);
  console.log(`  Auto-fixed        : ${report.totalFixed}`);
  console.log(`  Needs review      : ${report.totalNeedsReview}`);
  console.log();

  for (const c of report.companies) {
    const statusEmoji =
      c.action === "updated" ? "✅" :
      c.action === "no_change" ? "⚠️ " :
      c.action === "empty_board" ? "🪦" : "❓";

    console.log(`  ${statusEmoji} ${c.name}`);
    console.log(`     Action   : ${c.action}`);
    if (c.newAtsType) console.log(`     New ATS  : ${c.newAtsType}`);
    if (c.newSlug)    console.log(`     New slug : ${c.newSlug}`);
    if (c.usersAffected !== undefined) console.log(`     Users    : ${c.usersAffected} updated`);
    console.log(`     Reasoning: ${c.reasoning}`);
    console.log();
  }

  // ── 6. Optionally send email ─────────────────────────────────────────────
  if (sendEmail && report.companies.length > 0) {
    console.log("Sending health alert email…");
    await sendHealthAlertEmail(report);
    console.log("Email sent.");
  } else if (report.companies.length > 0) {
    console.log("(Pass --send-email to also send the report email)");
  }

  console.log(`\n${"═".repeat(60)}\n`);
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
