import { scrapeManual, fetchManualJobDetails } from '../src/lib/scrapers/manual';
import { prefilter } from '../src/lib/pipeline/prefilter';
import { prescreenByTitle } from '../src/lib/pipeline/titlePrescreen';
import { scoreJobs } from '../src/lib/pipeline/scorer';
import { prisma } from '../src/lib/prisma';

async function main() {
  const rawPrefs = await prisma.preferences.findFirst({ where: { user: { email: 'shortlist8x@gmail.com' } } });
  const resumes = await prisma.resume.findMany({ where: { userId: rawPrefs!.userId }, select: { extractedText: true, name: true } });
  await prisma.$disconnect();

  const excludedCategories: string[] = rawPrefs?.excludedCategories ? JSON.parse(rawPrefs.excludedCategories as string) : [];
  const targetLocations: string[] = rawPrefs?.targetLocations ? JSON.parse(rawPrefs.targetLocations as string) : [];
  const targetRoles: string[] = rawPrefs?.targetRoles ? JSON.parse(rawPrefs.targetRoles as string) : [];
  const seniorityLevels: string[] = rawPrefs?.seniorityLevels ? JSON.parse(rawPrefs.seniorityLevels as string) : [];
  const keywords: string[] = rawPrefs?.keywords ? JSON.parse(rawPrefs.keywords as string) : [];
  const learnedInsights: string | null = rawPrefs?.learnedInsights ?? null;
  const prefs = { id: rawPrefs!.id, excludedCategories, targetLocations, targetRoles, seniorityLevels, keywords };

  const { jobs } = await scrapeManual('https://stripe.com/jobs/search?office_locations=North+America--Chicago&remote_locations=North+America--US+Remote');
  const passed = jobs.filter(job => !prefilter(job.title, job.department, job.location, excludedCategories, targetLocations).excluded);
  const stubs = passed.map((j, i) => ({ ...j, id: i, location: j.location ?? null, department: j.department ?? null }));
  const selected = await prescreenByTitle(stubs, resumes, prefs);

  const details = await fetchManualJobDetails(selected.map(j => ({ id: j.id, url: j.url, title: j.title })));

  const jobsToScore = details
    .filter(d => d.descriptionHtml)
    .map(d => ({
      id: d.id,
      title: d.title,
      descriptionHtml: d.descriptionHtml!,
      location: null,
      department: null,
      url: selected.find(s => s.id === d.id)?.url ?? '',
      externalId: String(d.id),
      companyId: 13,
      postedAt: null,
      score: null,
      reasoning: null,
      isNew: true,
      isPrefiltered: false,
      prefilteredBy: null,
      digestId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      company: { name: 'Stripe' },
    }));

  console.log(`\nScoring ${jobsToScore.length} jobs...`);
  const { scored, scorerErrors, inputTokens, outputTokens } = await scoreJobs(jobsToScore as any, resumes, prefs, learnedInsights);

  console.log(`\n=== SCORES (tokens in:${inputTokens} out:${outputTokens}) ===`);
  const jobMap = new Map(jobsToScore.map(j => [j.id, j.title]));
  scored
    .sort((a, b) => b.relevanceScore - a.relevanceScore)
    .forEach((j, i) => console.log(`${String(i+1).padStart(3)}. [${j.relevanceScore}] ${jobMap.get(j.jobId) ?? j.jobId}\n       ${j.claudeNote}`));

  if (scorerErrors.length) console.log(`\nErrors: ${scorerErrors.join(', ')}`);
}

main().catch(console.error);
