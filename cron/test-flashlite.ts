import { scrapeManual } from '../src/lib/scrapers/manual';
import { prefilter } from '../src/lib/pipeline/prefilter';
import { prescreenByTitle } from '../src/lib/pipeline/titlePrescreen';
import { prisma } from '../src/lib/prisma';

async function main() {
  const rawPrefs = await prisma.preferences.findFirst({
    where: { user: { email: 'shortlist8x@gmail.com' } }
  });
  const resumes = await prisma.resume.findMany({
    where: { userId: rawPrefs!.userId },
    select: { extractedText: true }
  });
  await prisma.$disconnect();

  const excludedCategories: string[] = rawPrefs?.excludedCategories ? JSON.parse(rawPrefs.excludedCategories as string) : [];
  const targetLocations: string[] = rawPrefs?.targetLocations ? JSON.parse(rawPrefs.targetLocations as string) : [];
  const targetRoles: string[] = rawPrefs?.targetRoles ? JSON.parse(rawPrefs.targetRoles as string) : [];
  const seniorityLevels: string[] = rawPrefs?.seniorityLevels ? JSON.parse(rawPrefs.seniorityLevels as string) : [];
  const keywords: string[] = rawPrefs?.keywords ? JSON.parse(rawPrefs.keywords as string) : [];

  const prefs = { id: rawPrefs!.id, excludedCategories, targetLocations, targetRoles, seniorityLevels, keywords };

  const { jobs } = await scrapeManual('https://stripe.com/jobs/search?office_locations=North+America--Chicago&remote_locations=North+America--US+Remote');

  const passed = jobs.filter(job => {
    const { excluded } = prefilter(job.title, job.department, job.location, excludedCategories, targetLocations);
    return !excluded;
  });
  console.log(`After prefilter: ${passed.length} jobs`);

  const stubs = passed.map((j, i) => ({ ...j, id: i, location: j.location ?? null, department: j.department ?? null }));

  const selected = await prescreenByTitle(stubs, resumes, prefs);

  console.log(`\n=== FLASH LITE SELECTED (${selected.length}) ===`);
  selected.forEach((j, i) => console.log(`${String(i+1).padStart(3)}. ${j.title}`));
}

main().catch(console.error);
