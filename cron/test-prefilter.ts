import { scrapeManual } from '../src/lib/scrapers/manual';
import { prefilter } from '../src/lib/pipeline/prefilter';
import { prisma } from '../src/lib/prisma';

async function main() {
  // Get user prefs
  const rawPrefs = await prisma.preferences.findFirst({
    where: { user: { email: 'shortlist8x@gmail.com' } },
    select: { excludedCategories: true, targetLocations: true }
  });
  await prisma.$disconnect();

  const excludedCategories: string[] = rawPrefs?.excludedCategories ? JSON.parse(rawPrefs.excludedCategories as string) : [];
  const targetLocations: string[] = rawPrefs?.targetLocations ? JSON.parse(rawPrefs.targetLocations as string) : [];
  console.log('Excluded categories:', excludedCategories);

  // Scrape
  const { jobs } = await scrapeManual('https://stripe.com/jobs/search?office_locations=North+America--Chicago&remote_locations=North+America--US+Remote');
  console.log(`\nScraped: ${jobs.length} jobs`);

  // Prefilter
  const passed: typeof jobs = [];
  const removed: { title: string; reason: string }[] = [];

  for (const job of jobs) {
    const { excluded, reason } = prefilter(job.title, job.department, job.location, excludedCategories, targetLocations);
    if (excluded) {
      removed.push({ title: job.title, reason: reason ?? 'unknown' });
    } else {
      passed.push(job);
    }
  }

  console.log(`\n=== REMOVED (${removed.length}) ===`);
  removed.forEach((r, i) => console.log(`${String(i+1).padStart(3)}. [${r.reason}] ${r.title}`));

  console.log(`\n=== PASSED (${passed.length}) ===`);
  passed.forEach((j, i) => console.log(`${String(i+1).padStart(3)}. ${j.title}`));
}

main().catch(console.error);
