import HowItWorksPanel from "@/components/dashboard/HowItWorksPanel";

export default function AboutPage() {
  return (
    <div className="mx-auto w-full max-w-2xl lg:max-w-4xl space-y-10">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-gray-900">
          About Shortlist8x
        </h1>
        <p className="mt-2 text-sm text-gray-500">
          Why we built it, and who we built it for.
        </p>
      </div>

      <div className="rounded-lg bg-white p-8 shadow-sm ring-1 ring-black/5 space-y-5 text-gray-700 text-[15px] leading-relaxed">
        <h2 className="text-xl font-semibold text-gray-900">
          Why we built Shortlist8x
        </h2>
        <p>
          Most job searches look the same: open Indeed, search &ldquo;React
          developer,&rdquo; apply to 50 listings, and wait. It feels productive.
          The numbers say otherwise. Research puts the success rate of cold
          online applications somewhere between 0.1% and 2%, meaning you may
          need to submit hundreds of applications to land a single offer.
          Meanwhile, referrals convert at roughly 30–40%, and referred
          candidates are 7-8x more likely to be hired than those coming through
          job boards{" "}
          <span className="text-gray-400 text-sm">
            (Pinpoint, analysis of 4.5 million applications)
          </span>
          . The math is brutal: the way most people search for jobs is almost
          perfectly backwards.
        </p>

        <p>
          The reason the odds are so skewed is the hidden job market. Estimates
          suggest 50–70% of positions are filled before they&apos;re ever
          publicly posted — through referrals, recruiter outreach, and direct
          relationships. By the time a role appears on a job board, it&apos;s
          often already buried under hundreds of applicants, filtered through
          ATS systems that reject roughly 75% of submissions on formatting
          alone.
        </p>

        <p>
          The more effective strategy is to shrink the universe deliberately.
          Pick the 25–30 companies that genuinely excite you, follow them
          closely, and build real relationships there before a role opens — not
          after. One genuine connection inside a company you care about is worth
          more than 40 cold applications to companies you&apos;d have to look up
          to spell correctly.
        </p>

        <p>
          This site automates the &ldquo;watch closely&rdquo; part of that
          strategy. But it&apos;s really just scaffolding around a simpler idea:{" "}
          <span className="font-bold">jobs go to people, not resumes.</span>
        </p>
      </div>

      <div>
        <div className="flex items-center gap-3 mb-4">
          <span className="text-xs font-semibold uppercase tracking-widest text-indigo-500 whitespace-nowrap">
            How it works
          </span>
          <div className="flex-1 h-px bg-gray-200" />
        </div>
        <HowItWorksPanel />
      </div>

      <div className="rounded-lg bg-white p-8 shadow-sm ring-1 ring-black/5 space-y-5 text-gray-700 text-[15px] leading-relaxed">
        <h2 className="text-xl font-semibold text-gray-900">
          It&apos;s personal
        </h2>
        <p>
          This site came directly out of my own job search frustrations. In
          mid-2024 I was laid off from Google, and decided it was a good time to
          rethink my career. I completed a software engineering program and have
          been designing, building, and refining projects since — including this
          one.
        </p>

        <p>
          AI has made it easy to post jobs, filter applicants, mass-apply, and
          mass-generate cover letters, which means the signal-to-noise ratio for
          everyone has gotten worse. The answer, as the data above suggests,
          isn't to play that game harder. It's to play a different one entirely.
        </p>
        <p>
          My goal was always to go back into the job market better equipped. And
          the more I've built, the clearer it's become what I want to do:
          understand technology and businesses, and help make products work for
          people. I hope this site can be one small part of helping you connect
          with the companies and people where you can do your best work.
        </p>
        <p className="text-gray-900 font-medium">
          Ted (Creator of Shortlist8x)
        </p>
        <p>
          <a
            href="mailto:shortlist8x@gmail.com"
            className="text-indigo-600 hover:underline"
          >
            shortlist8x@gmail.com
          </a>
        </p>
      </div>

      <div className="rounded-lg bg-white p-8 shadow-sm ring-1 ring-black/5 space-y-5 text-gray-700 text-[15px] leading-relaxed">
        <h2 className="text-xl font-semibold text-gray-900">How we built it</h2>
        <p>
          I came to software development late, through a six-month program and a
          lot of self-directed learning, not through a traditional engineering
          path. I started with healthy skepticism — wanting to learn the way we
          most effectively learn: struggling through problems, reading
          documentation, testing and iterating. I used AI mostly as a sounding
          board, but I was always writing the code.
        </p>
        <p>
          Experimenting with Claude Code changed that. These agentic tools have
          moved well beyond generating code snippets: they can now handle
          fully-functional, reasonably complex software, as long as someone who
          understands how software works is steering. I'd estimate 90% of this
          site was written by AI, with me guiding decisions around architecture,
          design, and user experience.
        </p>
        <p>
          That makes me both excited and genuinely anxious. Excited because I
          can build and ship things that would have taken me much longer alone.
          Anxious because the same dynamic that's flooding job boards with
          AI-generated applications is reshaping what it means to build
          software...and the future of work more broadly. But what I do know is
          that this technology can be an enabler for people to do more, build
          more, and prosper. I'd like to think this is one very small example of
          that — and I'm excited to watch it grow.
        </p>
      </div>
    </div>
  );
}
