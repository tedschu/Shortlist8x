export const metadata = {
  title: "Privacy Policy — Shortlist8x",
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-2xl py-10 space-y-8 text-gray-800">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">Shortlist8x</p>
        <h1 className="mt-1 text-2xl font-bold text-gray-900">Privacy Policy</h1>
        <p className="mt-1 text-sm text-gray-500">Effective Date: March 19, 2026</p>
      </div>

      <p className="text-sm leading-relaxed text-gray-600">
        Shortlist8x ("the Service") is operated by Far West LLC ("we," "us," or "our"). This Privacy Policy explains how we collect, use, store, and protect your personal information when you use shortlist8x.com and related services.
      </p>
      <p className="text-sm leading-relaxed text-gray-600">
        By creating an account or using the Service, you agree to the practices described in this policy. If you do not agree, please do not use the Service.
      </p>

      <Section title="1. Information We Collect">
        <p><strong>Account Information.</strong> When you register, we collect your email address and any authentication credentials associated with your chosen sign-in method (e.g., email/password, Google OAuth, or magic link). We do not store third-party passwords; OAuth tokens are managed by the identity provider.</p>
        <p><strong>Profile and Resume Data.</strong> You may provide resume text, skills, job title preferences, and other professional profile information to enable AI-powered job matching.</p>
        <p><strong>Company Shortlist and Preferences.</strong> We store the list of target companies you create, your job preference settings, and any ratings or feedback you provide on matched jobs.</p>
        <p><strong>Usage Data.</strong> We collect basic server logs (IP address, browser type, pages visited, timestamps). We currently do not use third-party analytics services, but may introduce tools such as Google Analytics in the future. If we do, this policy will be updated accordingly.</p>
        <p><strong>Cookies.</strong> We use cookies strictly for session management and authentication. We do not use advertising or cross-site tracking cookies.</p>
      </Section>

      <Section title="2. How We Use Your Information">
        <p>We use the information we collect for the following purposes:</p>
        <ul>
          <li>To create and maintain your account and authenticate your identity.</li>
          <li>To scrape and monitor job postings from your target companies and match them against your profile using AI.</li>
          <li>To generate fit scores, job recommendations, and (where applicable) tailored cover letter drafts.</li>
          <li>To send you email digests containing your ranked job matches.</li>
          <li>To improve the Service, fix bugs, and develop new features.</li>
          <li>To respond to your support requests and feedback.</li>
        </ul>
      </Section>

      <Section title="3. Third-Party AI Processing">
        <p>To provide job matching and scoring, we send portions of your profile and resume data to third-party AI providers (currently Anthropic and/or Google Gemini) via their APIs. This data is transmitted securely and is subject to each provider's data processing terms. Key points:</p>
        <ul>
          <li>We send only the minimum data necessary for job analysis (e.g., relevant skills, experience summary, job description text).</li>
          <li>We do not send your email address or authentication credentials to AI providers.</li>
          <li>Anthropic and Google process data per their respective privacy and API terms, which generally prohibit using API inputs for model training.</li>
          <li>We do not control the data practices of these third-party providers and encourage you to review their privacy policies.</li>
        </ul>
      </Section>

      <Section title="4. Data Storage and Security">
        <p>Your data is stored in a managed PostgreSQL database hosted on Render, a U.S.-based cloud infrastructure provider. We implement commercially reasonable security measures, including encrypted connections (TLS/SSL), secure authentication practices, and restricted database access. However, no method of electronic transmission or storage is 100% secure, and we cannot guarantee absolute security.</p>
      </Section>

      <Section title="5. Data Sharing">
        <p>We do not sell, rent, or share your personal information with third parties for their marketing purposes. We may share data only in the following circumstances:</p>
        <ul>
          <li>With third-party AI providers as described in Section 3, solely to operate the Service.</li>
          <li>With service providers (e.g., hosting, email delivery) who assist in operating the Service and are bound by confidentiality obligations.</li>
          <li>If required by law, regulation, legal process, or governmental request.</li>
          <li>In connection with a merger, acquisition, or sale of assets, in which case you would be notified.</li>
        </ul>
      </Section>

      <Section title="6. Data Retention">
        <p>We retain your data for as long as your account is active or as needed to provide the Service. If you delete your account, all of your personal data is immediately and permanently removed from our systems. This includes your profile, resume text, company shortlist, preferences, and any associated job match history.</p>
      </Section>

      <Section title="7. Your Rights and Choices">
        <p>Depending on your jurisdiction, you may have certain rights regarding your personal data, including the right to access, correct, delete, or export your data. You may also unsubscribe from email digests at any time using the link provided in each email. To exercise any of these rights or to request account deletion, contact us at <a href="mailto:shortlist8x@gmail.com" className="text-indigo-600 hover:underline">shortlist8x@gmail.com</a>.</p>
        <p>If you are a California resident, you have additional rights under the California Consumer Privacy Act (CCPA), including the right to know what personal information we collect and the right to request deletion. We do not sell personal information as defined by the CCPA.</p>
      </Section>

      <Section title="8. Children's Privacy">
        <p>The Service is not directed to individuals under the age of 16. We do not knowingly collect personal information from children. If we learn that we have collected data from a child under 16, we will take steps to delete it promptly.</p>
      </Section>

      <Section title="9. Changes to This Policy">
        <p>We may update this Privacy Policy from time to time. If we make material changes, we will notify you by email or by posting a notice on the Service before the changes take effect. Your continued use of the Service after any changes constitutes acceptance of the updated policy.</p>
      </Section>

      <Section title="10. Contact Us">
        <p>If you have questions about this Privacy Policy, please contact us at:</p>
        <p>
          Far West LLC<br />
          Email: <a href="mailto:shortlist8x@gmail.com" className="text-indigo-600 hover:underline">shortlist8x@gmail.com</a><br />
          Website: <a href="https://shortlist8x.com" className="text-indigo-600 hover:underline">https://shortlist8x.com</a>
        </p>
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold text-gray-900">{title}</h2>
      <div className="space-y-3 text-sm leading-relaxed text-gray-600 [&_ul]:mt-2 [&_ul]:space-y-1.5 [&_ul]:list-disc [&_ul]:pl-5">
        {children}
      </div>
    </section>
  );
}
