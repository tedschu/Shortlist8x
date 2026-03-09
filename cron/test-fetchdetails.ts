import { scrapeManual, fetchManualJobDetails } from '../src/lib/scrapers/manual';
import { prefilter } from '../src/lib/pipeline/prefilter';
import { prescreenByTitle } from '../src/lib/pipeline/titlePrescreen';
import { prisma } from '../src/lib/prisma';

async function main() {
  const rawPrefs = await prisma.preferences.findFirst({ where: { user: { email: 'shortlist8x@gmail.com' } } });
  const resumes = await prisma.resume.findMany({ where: { userId: rawPrefs!.userId }, select: { extractedText: true } });
  await prisma.$disconnect();

  const excludedCategories: string[] = rawPrefs?.excludedCategories ? JSON.parse(rawPrefs.excludedCategories as string) : [];
  const targetLocations: string[] = rawPrefs?.targetLocations ? JSON.parse(rawPrefs.targetLocations as string) : [];
  const targetRoles: string[] = rawPrefs?.targetRoles ? JSON.parse(rawPrefs.targetRoles as string) : [];
  const seniorityLevels: string[] = rawPrefs?.seniorityLevels ? JSON.parse(rawPrefs.seniorityLevels as string) : [];
  const keywords: string[] = rawPrefs?.keywords ? JSON.parse(rawPrefs.keywords as string) : [];
  const prefs = { id: rawPrefs!.id, excludedCategories, targetLocations, targetRoles, seniorityLevels, keywords };

  const { jobs } = await scrapeManual('https://stripe.com/jobs/search?office_locations=North+America--Chicago&remote_locations=North+America--US+Remote');
  const passed = jobs.filter(job => !prefilter(job.title, job.department, job.location, excludedCategories, targetLocations).excluded);
  const stubs = passed.map((j, i) => ({ ...j, id: i, location: j.location ?? null, department: j.department ?? null }));
  const selected = await prescreenByTitle(stubs, resumes, prefs);

  console.log(`\nFetching details for ${selected.length} jobs...`);

  const details = await fetchManualJobDetails(
    selected.map(j => ({ id: j.id, url: j.url, title: j.title }))
  );

  console.log(`\n=== DETAIL FETCH RESULTS (${details.length}) ===`);
  details.forEach((d, i) => {
    const descLen = d.descriptionHtml?.length ?? 0;
    console.log(`${String(i+1).padStart(3)}. [${descLen > 0 ? `${descLen} chars` : 'NO DESC'}] ${d.title}`);
  });
}

main().catch(console.error);
