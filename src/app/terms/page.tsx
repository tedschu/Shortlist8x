export const metadata = {
  title: "Terms of Service — Shortlist8x",
};

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-2xl py-10 space-y-8 text-gray-800">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">
          Shortlist8x
        </p>
        <h1 className="mt-1 text-2xl font-bold text-gray-900">
          Terms of Service
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          Effective Date: March 19, 2026
        </p>
      </div>

      <p className="text-sm leading-relaxed text-gray-600">
        These Terms of Service ("Terms") govern your access to and use of
        Shortlist8x ("the Service"), operated by Far West LLC ("we," "us," or
        "our"). By creating an account or using the Service, you agree to be
        bound by these Terms. If you do not agree, do not use the Service.
      </p>

      <Section title="1. Description of Service">
        <p>
          Shortlist8x is a job search tool that monitors job postings at
          companies you select, uses AI to score and rank those postings against
          your professional profile, and delivers curated results via email
          digest and web dashboard. The Service may also generate suggested
          cover letter content and recommend additional job sources.
        </p>
      </Section>

      <Section title="2. Eligibility">
        <p>
          You must be at least 16 years old to use the Service. By using the
          Service, you represent that you meet this requirement and that the
          information you provide is accurate.
        </p>
      </Section>

      <Section title="3. Account Responsibilities">
        <p>
          You are responsible for maintaining the confidentiality of your
          account credentials and for all activity that occurs under your
          account. You agree to provide accurate, current information and to
          notify us promptly if you become aware of unauthorized access. We
          reserve the right to suspend or terminate accounts that violate these
          Terms.
        </p>
      </Section>

      <Section title="4. Acceptable Use">
        <p>You agree not to:</p>
        <ul>
          <li>
            Use the Service for any unlawful purpose or in violation of any
            applicable laws or regulations.
          </li>
          <li>
            Attempt to access, scrape, or interfere with the Service's
            infrastructure, other users' data, or any systems connected to the
            Service.
          </li>
          <li>
            Use automated tools (bots, scripts, crawlers) to access the Service
            beyond its intended functionality.
          </li>
          <li>
            Upload malicious content, viruses, or any material that could harm
            the Service or other users.
          </li>
          <li>
            Resell, redistribute, or commercially exploit the Service or its
            outputs without our written consent.
          </li>
          <li>Misrepresent your identity or impersonate another person.</li>
        </ul>
      </Section>

      <Section title="5. AI-Generated Content">
        <p>
          The Service uses third-party AI models (currently provided by
          Anthropic and/or Google Gemini) to analyze job postings, generate fit
          scores, and produce suggested content such as cover letter drafts. You
          acknowledge and agree that:
        </p>
        <ul>
          <li>
            AI-generated outputs are suggestions only. You are solely
            responsible for reviewing, editing, and deciding whether to use any
            AI-generated content.
          </li>
          <li>
            AI outputs may contain errors, inaccuracies, or biases. We do not
            guarantee the accuracy, completeness, or suitability of any
            AI-generated content.
          </li>
          <li>
            Job fit scores are estimates based on the information you provide
            and the AI's analysis. They do not guarantee employment outcomes.
          </li>
        </ul>
      </Section>

      <Section title="6. Job Data and Third-Party Content">
        <p>
          The Service aggregates publicly available job posting data from
          third-party employer websites. We do not control, verify, or guarantee
          the accuracy, completeness, or timeliness of any job listing. Job
          postings may be removed, filled, or changed by employers at any time
          without notice to us. We are not a recruiter, staffing agency, or
          employer, and we are not a party to any employment relationship.
        </p>
        <p>
          Some employer websites use technology that limits or prevents
          automated retrieval of job posting data. In these cases, the Service
          may be unable to collect, display, or score job listings from those
          employers. We will notify you within the Service when a company on
          your shortlist has limited or unavailable job data, but we do not
          guarantee coverage of any particular employer's job postings. Our
          ability to retrieve listings depends on factors outside our control,
          including changes employers may make to their websites or applicant
          tracking systems at any time.
        </p>
      </Section>

      <Section title="7. Intellectual Property">
        <p>
          The Service, including its design, code, features, and branding, is
          owned by Far West LLC and is protected by applicable intellectual
          property laws. You retain ownership of the content you provide (resume
          text, preferences, feedback). By submitting content to the Service,
          you grant us a limited, non-exclusive license to use that content
          solely to operate and improve the Service.
        </p>
      </Section>

      <Section title="8. Pricing and Payment">
        <p>
          The Service is currently offered free of charge during its beta
          period. We reserve the right to introduce paid plans or change pricing
          in the future. If we do, we will provide reasonable advance notice and
          you will not be charged without your affirmative consent.
        </p>
      </Section>

      <Section title="9. Service Availability and Modifications">
        <p>
          We strive to keep the Service available and functional, but we do not
          guarantee uninterrupted or error-free operation. We may modify,
          suspend, or discontinue any part of the Service at any time, with or
          without notice. We will make reasonable efforts to notify you of
          significant changes.
        </p>
      </Section>

      <Section title="10. Disclaimer of Warranties">
        <p className="uppercase text-xs tracking-wide leading-relaxed">
          The Service is provided "as is" and "as available" without warranties
          of any kind, whether express, implied, or statutory, including but not
          limited to implied warranties of merchantability, fitness for a
          particular purpose, and non-infringement. We do not warrant that the
          Service will be uninterrupted, error-free, or secure, or that any
          defects will be corrected.
        </p>
      </Section>

      <Section title="11. Limitation of Liability">
        <p className="uppercase text-xs tracking-wide leading-relaxed">
          To the maximum extent permitted by law, Far West LLC and its officers,
          employees, and agents shall not be liable for any indirect,
          incidental, special, consequential, or punitive damages, or any loss
          of profits, data, or opportunities, arising out of or related to your
          use of the Service, regardless of the theory of liability. Our total
          aggregate liability shall not exceed the amount you have paid us in
          the twelve months preceding the claim, or $50, whichever is greater.
        </p>
      </Section>

      <Section title="12. Indemnification">
        <p>
          You agree to indemnify and hold harmless Far West LLC from any claims,
          losses, liabilities, damages, costs, and expenses (including
          reasonable attorney's fees) arising out of your use of the Service,
          your violation of these Terms, or your violation of any rights of a
          third party.
        </p>
      </Section>

      <Section title="13. Termination">
        <p>
          You may stop using the Service and delete your account at any time. We
          may suspend or terminate your access if you violate these Terms or if
          we discontinue the Service. Upon termination, your right to use the
          Service ceases immediately. Sections that by their nature should
          survive termination (including Sections 10, 11, 12, and 14) will
          survive.
        </p>
      </Section>

      <Section title="14. Governing Law and Disputes">
        <p>
          These Terms are governed by the laws of the State of Illinois, without
          regard to conflict of law principles. Any disputes arising from these
          Terms or your use of the Service shall be resolved in the state or
          federal courts located in Kane County, Illinois, and you consent to
          personal jurisdiction in those courts.
        </p>
      </Section>

      <Section title="15. Changes to These Terms">
        <p>
          We may update these Terms from time to time. If we make material
          changes, we will notify you by email or by posting a notice on the
          Service. Your continued use of the Service after changes take effect
          constitutes acceptance of the updated Terms. If you do not agree to
          updated Terms, you should stop using the Service.
        </p>
      </Section>

      <Section title="16. Contact Us">
        <p>If you have questions about these Terms, please contact us at:</p>
        <p>
          Far West LLC
          <br />
          Email:{" "}
          <a
            href="mailto:shortlist8x@gmail.com"
            className="text-indigo-600 hover:underline"
          >
            shortlist8x@gmail.com
          </a>
          <br />
          Website:{" "}
          <a
            href="https://shortlist8x.com"
            className="text-indigo-600 hover:underline"
          >
            https://shortlist8x.com
          </a>
        </p>
      </Section>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold text-gray-900">{title}</h2>
      <div className="space-y-3 text-sm leading-relaxed text-gray-600 [&_ul]:mt-2 [&_ul]:space-y-1.5 [&_ul]:list-disc [&_ul]:pl-5">
        {children}
      </div>
    </section>
  );
}
