import { scrapeManual } from '../src/lib/scrapers/manual';

async function main() {
  const { jobs } = await scrapeManual('https://apply.careers.microsoft.com/careers?start=0&location=Chicago%2C++IL%2C++United+States&pid=1970393556754642&sort_by=distance&filter_distance=160&filter_include_remote=1');
  console.log('TOTAL:', jobs.length);
  jobs.forEach((j, i) => {
    console.log(`${String(i+1).padStart(3)}. ${j.title} | ${j.location ?? 'null'} | ${j.url}`);
  });
}

main().catch(console.error);
