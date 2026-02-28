export default function AboutPage() {
  return (
    <div className="max-w-2xl space-y-10">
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

      <div className="rounded-lg bg-white p-8 shadow-sm ring-1 ring-black/5 space-y-5 text-gray-700 text-[15px] leading-relaxed">
        <h2 className="text-xl font-semibold text-gray-900">
          It&apos;s personal
        </h2>
        <p>
          In mid-2024 I was laid off from my role in product strategy and UX
          research at Google, and decided it was a good time to rethink my
          career. I completed a software engineering program, and have been
          designing, building, and refining projects since - including
          planible.co and this one.
        </p>
        <p>
          My goal was always to go back into the job market, better equipped.
          And the more I&apos;ve built, the clearer it&apos;s become what I want
          to do: understand technology and businesses, and help{" "}
          <span className="font-bold">make products work for people.</span>
        </p>
        <p>
          This site came directly out of my own job search frustrations. AI has
          made it easy to post jobs, filter applicants, mass-apply, and
          mass-generate cover letters — which means the signal-to-noise ratio
          for everyone has gotten worse. The answer, as the data above suggests,
          isn&apos;t to play that game harder. It&apos;s to play a different one
          entirely. And so, I hope this site can be even one small part of
          helping you to connect better with the people and companies that work
          for you, and where you can succeed.
        </p>
        <p>Thank you!</p>
        <p className="text-gray-900 font-medium">
          Ted (Creator of Shortlist8x)
        </p>
        <p>
          <a
            href="mailto:ted@planible.co"
            className="text-indigo-600 hover:underline"
          >
            shortlist8x@gmail.com
          </a>
        </p>
      </div>

      <div className="rounded-lg bg-white p-8 shadow-sm ring-1 ring-black/5 space-y-5 text-gray-700 text-[15px] leading-relaxed">
        <h2 className="text-xl font-semibold text-gray-900">How we built it</h2>
        <p>
          I&apos;ve seen, just in the past 1.5 years that I&apos;ve been
          learning to design and build software, how much AI has changed the
          game. I started with a healthy skepticism of AI and coding, wanting to
          learn the way that we most effectively learn &mdash; struggling
          through problems, reading documentation, testing and iterating, and
          getting feedback from real people. I used AI mostly as a partner
          engineer, where I could ask for feedback and guidance on questions,
          and also to check through my code for errors and optimizations.
        </p>
        <p>
          Experimenting with Claude Code changed all of that. These embedded,
          agentic tools (e.g. AIs supervising other AIs, and able to work within
          your computer) have moved well beyond generating snippets of code
          &mdash; they can now handle fully-functional, reasonably complex
          software, as long as someone who understands how software works is
          steering. I&apos;d estimate that 90% of this site was written by AI,
          with me guiding decisions around architecture, hosting, design, and
          user experience. The capabilities of these tools are undoubtedly
          brilliant, which makes me both excited and a little anxious about the
          implications for how we work and what it means for the job market.
        </p>
        <p>
          But, what this technology does do, in this context, is to enable me to
          focus on shipping features for users, iterating on feedback, and focus
          more exclusively on creating interesting products that solve real
          problems. It's been incredibly fulfilling - and fun - to work this
          way. More to come!
        </p>
      </div>
    </div>
  );
}
