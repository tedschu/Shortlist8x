/**
 * One-time backfill: re-extract descriptionText from descriptionHtml for all
 * existing jobs using the improved htmlToText (strips script/style/nav/header/footer
 * and prefers semantic content regions).
 *
 * Run with:
 *   env $(cat .env.local | grep -v '^#' | xargs) npx ts-node -P tsconfig.cron.json -r tsconfig-paths/register cron/backfill-descriptions.ts
 */

import { PrismaClient } from "@prisma/client";
import { htmlToText } from "../src/lib/scrapers/greenhouse";

const prisma = new PrismaClient();

const BATCH = 100;

async function main() {
  const total = await prisma.job.count({ where: { descriptionHtml: { not: null } } });
  console.log(`[backfill] ${total} jobs with descriptionHtml to process`);

  let updated = 0;
  let skip = 0;

  while (true) {
    const jobs = await prisma.job.findMany({
      where: { descriptionHtml: { not: null } },
      select: { id: true, descriptionHtml: true },
      skip,
      take: BATCH,
      orderBy: { id: "asc" },
    });

    if (jobs.length === 0) break;

    for (const job of jobs) {
      const newText = htmlToText(job.descriptionHtml!);
      await prisma.job.update({
        where: { id: job.id },
        data: { descriptionText: newText },
      });
      updated++;
    }

    console.log(`[backfill] ${updated}/${total} updated...`);
    skip += BATCH;
  }

  console.log(`[backfill] Done. ${updated} records updated.`);
}

main().catch(console.error).finally(() => prisma.$disconnect());
