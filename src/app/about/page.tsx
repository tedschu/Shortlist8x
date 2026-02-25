export default function AboutPage() {
  return (
    <div className="max-w-2xl space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">
          Why we built Shortlist8x
        </h1>
      </div>

      <div className="space-y-5 text-gray-700 text-[15px] leading-relaxed">
        <p>
          Most job searches look the same: open Indeed, search &ldquo;React
          developer,&rdquo; apply to 50 listings, and wait. It feels productive.
          The numbers say otherwise. Research puts the success rate of cold
          online applications somewhere between 0.1% and 2%, meaning you may
          need to submit hundreds of applications to land a single offer.
          Meanwhile, referrals convert at roughly 30–40%, and referred
          candidates are 7x more likely to be hired than those coming through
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
          <span style={{ fontWeight: "bold" }}>
            jobs go to people, not resumes.
          </span>
        </p>
      </div>

      <div>
        <h1 className="text-2xl font-bold text-gray-900">It's personal</h1>
      </div>

      <div className="space-y-5 text-gray-700 text-[15px] leading-relaxed">
        <p>
          In mid-2024 I was laid off from my role in product strategy and UX
          research at Google, and decided it was a good time to rethink things.
          I completed a software engineering program, and have been designing,
          building, and refining projects since - including planible.co and this
          one.
        </p>
        <p>
          My goal was always to go back into the job market, better equipped.
          And the more I've built, the clearer it's become what I want to do:
          understand technology and businesses, and help{" "}
          <span style={{ fontWeight: "bold" }}>
            make products work for people.
          </span>
        </p>
        <p>
          This site came directly out of my own job search frustrations. AI has
          made it easy to post jobs, filter applicants, mass-apply, and
          mass-generate cover letters — which means the signal-to-noise ratio
          for everyone has gotten worse. The answer, as the data above suggests,
          isn't to play that game harder. It's to play a different one entirely.
          And so, I hope this site can be even one small part of helping you to
          connect better with the people and companies that work for you, and
          where you can succeed.
        </p>
        <p>Thank you!</p>
        <p>Ted (Creator of Shortlist8x)</p>
        <p>ted@planible.co</p>
      </div>

      <div>
        <h1 className="text-2xl font-bold text-gray-900">How we built it</h1>
      </div>

      <div className="space-y-5 text-gray-700 text-[15px] leading-relaxed">
        <p>
          I've seen, just in the past 1.5 years that I've been learning to
          design and build software, how much AI has changed the game. I started
          off with a healthy skepticism, wanting to stay away from AI tools so
          that I could learn in the way that humans tend to actually learn,
          meaning, actually taking the time to struggle through problems, read
          documentation, test and iterate, and get feedback from real humans.
          This changed recently when I experimented with Claude Code.
        </p>
        <p>
          No longer are these tools just capable of writing some code - now they
          can handle fully-functional software. Even rather complex software, as
          long as the AI is guided by someone that knows how software works. And
          so, I would estimate that 95% of this site was written by AI, with me
          guiding on decisions like architectural approaches, where to host,
          design / UI, etc.
        </p>
      </div>
    </div>
  );
}
