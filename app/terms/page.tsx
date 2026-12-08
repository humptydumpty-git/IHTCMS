import type { Metadata } from 'next';
import { LegalPage } from '@/components/LegalPage';

export const metadata: Metadata = {
  title: 'Terms of use · IHTCMS',
  description: 'Draft terms and conditions for authorised use of IHTCMS.',
  robots: { index: false, follow: false },
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of use"
      description="Proposed conditions for people authorised by [Church legal name] to use its IHTCMS church workspace."
    >
      <section>
        <h2>1. Parties, scope and approval</h2>
        <p>These terms are intended to apply between <strong>[Church legal name]</strong> at [address and jurisdiction] (the “Church”) and each person authorised to use the Church's IHTCMS workspace (“User”). Replace the placeholders, identify the responsible IHTCMS operator and obtain formal church and legal approval before relying on this draft. If a separate service agreement applies, identify it here and state which document takes priority.</p>
      </section>

      <section>
        <h2>2. Authorised accounts and access</h2>
        <ul>
          <li>Use only an account assigned to you by an authorised Church administrator, and use the workspace only for approved Church purposes.</li>
          <li>Keep credentials private, use a unique password, protect devices and report suspected compromise or mistaken access promptly to [security contact].</li>
          <li>Do not share accounts, impersonate another user, bypass role controls, probe the service, or copy data beyond your assigned responsibility.</li>
          <li>Access may be changed or removed when a role ends, a security concern arises or the Church's access policy requires it.</li>
        </ul>
        <p>The Church decides which roles to grant and remains responsible for reviewing those assignments. A screen or role selector is not permission to use data beyond the access granted by the database and Church policy.</p>
      </section>

      <section>
        <h2>3. Responsible handling of church information</h2>
        <p>Users must enter accurate information, use only fields needed for an approved purpose, respect member and visitor contact preferences, and follow the Church's privacy, safeguarding, records-retention and incident procedures. Do not enter information you are not authorised to handle or include sensitive details in announcements, sermon summaries, general notes or push notifications.</p>
        <p>Church records belong to or are controlled by [Church legal name], subject to applicable law and any rights of the individuals described in the privacy notice. Users must not export, disclose or reuse records for personal, commercial, political or unrelated purposes. Report errors or requests from a data subject to [Church contact] rather than making unauthorised copies.</p>
      </section>

      <section>
        <h2>4. Financial and reporting limitations</h2>
        <p>IHTCMS reports are operational summaries based on information entered into the workspace. Attendance totals do not identify individuals unless individual check-ins were recorded. The punctuality measure compares timestamped individual check-ins with the recorded service start time; “on time” means at or before that time, with no grace period. Headcount-only records are excluded. Service counts use the optional service leader/responsible-person field; sermon speakers and attendance recorders are counted separately. Missing or inaccurate source data can make results incomplete.</p>
        <p>Financial totals are not an audit, accounting opinion, tax calculation or assurance that records are complete. Void/reversal status, date selection, role-based visibility and data entry affect the result. Reconcile reports with the Church's source records and have an authorised finance reviewer approve figures before formal or statutory use.</p>
      </section>

      <section>
        <h2>5. Notifications and installed app</h2>
        <p>Installing IHTCMS on a device is optional. Web-push alerts require a supported browser and user permission, may be delayed or unavailable, and can appear on a lock screen. Users may revoke notification permission in browser or device settings. Do not rely on notifications for emergencies, safeguarding escalation or time-critical pastoral care.</p>
      </section>

      <section>
        <h2>6. Availability, backups and external services</h2>
        <p>IHTCMS depends on internet access and third-party hosting and authentication services. The service may be unavailable for maintenance, outages or changes. Confirm the actual hosting and data-processing terms for the Church's deployment; the current configuration uses Supabase and Vercel, and may share underlying identity infrastructure with another application. That does not itself grant other application users access to this Church workspace.</p>
        <p>Users must not assume that an export, device cache or backup is complete or recoverable. The Church must define retention, backup ownership, restoration tests and a fallback procedure. If the service is unavailable, use [approved operational fallback] and reconcile later without creating unauthorised duplicate records.</p>
      </section>

      <section>
        <h2>7. Prohibited conduct and safeguarding</h2>
        <p>Do not use IHTCMS to harass, discriminate, threaten, exploit, unlawfully monitor or retaliate against anyone. Do not upload malware, attempt unauthorised access, or use records to pressure people into giving, volunteering or disclosing personal information. Follow the Church's safeguarding rules; a report in IHTCMS is not a substitute for an immediate safety response or a report required by law.</p>
      </section>

      <section>
        <h2>8. Suspension, correction and termination</h2>
        <p>The Church may suspend access while investigating misuse or a security incident, and may remove an account when authorisation ends. The Church should provide a fair process, preserve necessary audit records, communicate an appeal contact and handle data requests under the privacy notice and applicable law. Users should return or securely delete unauthorised exports when access ends, subject to approved records requirements.</p>
      </section>

      <section>
        <h2>9. Disclaimer and liability terms to complete</h2>
        <p>Do not treat these draft terms as establishing a final warranty, indemnity or limitation of liability. Church leadership and qualified counsel must set those provisions, the responsible service operator, support contact, fees (if any), intellectual-property terms and remedies in a way permitted by the applicable law.</p>
      </section>

      <section>
        <h2>10. Governing law, disputes and changes</h2>
        <p>Governing law: [jurisdiction]. Dispute contact and process: [insert the Church's approved process]. Effective date: [date after approval]. The Church should explain how it will notify Users of material changes and obtain renewed acknowledgement where required. If a provision is invalid under local law, obtain advice about whether the remaining provisions may continue.</p>
      </section>

      <section>
        <h2>11. Acknowledgement</h2>
        <p>By using the Church workspace after these terms have been formally approved and presented to you, you acknowledge the conditions applicable to your authorised role. Add an explicit acceptance/consent workflow only if the Church has decided it is appropriate and lawful; this page alone does not record a user's acceptance.</p>
      </section>
    </LegalPage>
  );
}
