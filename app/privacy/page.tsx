import type { Metadata } from 'next';
import { LegalPage } from '@/components/LegalPage';

export const metadata: Metadata = {
  title: 'Privacy notice · IHTCMS',
  description: 'Draft privacy notice for a church using IHTCMS.',
  robots: { index: false, follow: false },
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy notice"
      description="How [Church legal name] proposes to collect, use, protect and retain information in its IHTCMS workspace."
    >
      <section>
        <h2>1. Who is responsible</h2>
        <p><strong>Controller / church:</strong> [Church legal name], [registered address and jurisdiction]. <strong>Privacy contact:</strong> [name or role and contact details]. The church—not the IHTCMS software—decides which personal information to enter and why. Confirm whether another organisation is a joint controller or service provider before publication.</p>
        <p>This notice applies to the church's IHTCMS use, including authorised staff accounts, member and visitor records, attendance, programme, sermon, finance summaries, physical-inventory records and related audit events.</p>
      </section>

      <section>
        <h2>2. Information the church may handle</h2>
        <ul>
          <li><strong>Account and access data:</strong> email, username, first and last name, church role, sign-in/security events and account status.</li>
          <li><strong>Member information:</strong> name, contact details, address, membership dates/status, household links and any optional fields the church chooses to use.</li>
          <li><strong>Attendance and participation:</strong> service/event, date and time, headcounts, visitor totals, named member check-ins and the account that recorded them.</li>
          <li><strong>Visitor and pastoral information:</strong> contact preferences, follow-up status and notes entered by authorised users. Do not enter highly sensitive details unless the church has approved a lawful, necessary and suitably protected process.</li>
          <li><strong>Operational records:</strong> programmes, sermons, announcements, giving/expense entries, inventory details and audit metadata showing what type of record changed and when.</li>
          <li><strong>Device and delivery data:</strong> a browser push subscription if a user opts in, plus limited technical information required to operate the service.</li>
        </ul>
        <p>Use optional fields only where there is a defined purpose. Do not collect passwords in IHTCMS records, and never put passwords, authentication tokens, payment-card details or confidential counselling transcripts into notes.</p>
      </section>

      <section>
        <h2>3. Why information is used</h2>
        <p>The church may use information to administer membership and pastoral contact, record attendance, coordinate services and volunteers, manage visitor follow-up, keep internal stewardship records, communicate approved notices, secure accounts and meet its documented governance duties. Confirm the church's purposes and applicable lawful basis before collecting real records. Do not rely on a general church relationship as blanket consent for every use.</p>
      </section>

      <section>
        <h2>4. Access and sharing</h2>
        <p>Access is intended to be limited by church role and database policy. The church should grant named accounts only to people who need them, review access regularly and remove access promptly when a role ends. Users should not share accounts or export records to personal devices or messaging groups without approval.</p>
        <p>IHTCMS is configured to use Supabase for authentication/database services and Vercel for web hosting. Confirm the actual processors, hosting regions, support access, backups and cross-border-transfer terms for the deployment before approval. The current project configuration may share an Auth provider or infrastructure with another application; shared infrastructure alone does not grant that application's users access to IHTCMS records, but the church should verify the actual data flows and agreements.</p>
        <p>Information is not to be sold or used for unrelated advertising. If the church adds analytics, messaging, payment or other integrations, update this notice and assess their access before activation.</p>
      </section>

      <section>
        <h2>5. Children, pastoral notes and sensitive information</h2>
        <p>Record information about children only where necessary, with appropriate guardian involvement and safeguards required by the applicable law and church policy. Limit access to pastoral notes and other sensitive information to specifically authorised roles. Ordinary attendance and contact records should not contain medical, safeguarding or counselling details.</p>
        <p>Confidentiality is not absolute where disclosure is required to protect someone from harm or by law. The church should publish a safeguarding and escalation process, including who receives concerns and how urgent risks are referred to competent authorities.</p>
      </section>

      <section>
        <h2>6. Retention, correction and requests</h2>
        <p>Retention periods have not been set by this template. Before launch, adopt a schedule for active members, former members, visitors, attendance, financial records, safeguarding material, audit logs, backups and device subscriptions. Keep only what is necessary and securely dispose of or de-identify records when the approved period ends, subject to legal holds and applicable recordkeeping duties.</p>
        <p>To request access, correction, deletion, restriction or an explanation of a record, contact [privacy contact] at [email / address]. The church will verify the requester, assess the request under applicable law and explain any lawful reason it cannot be fully met. Do not promise deletion from backups or statutory records without confirming the technical and legal process.</p>
      </section>

      <section>
        <h2>7. Security and incidents</h2>
        <p>The system uses authenticated accounts, role-based access controls and audit events, but no online system can guarantee absolute security. The church should use strong unique passwords, enable available protections for privileged accounts, keep devices updated, sign out of shared devices and report suspected loss or unauthorised access immediately to [incident contact]. The church should document a breach assessment and notification process that meets local requirements.</p>
      </section>

      <section>
        <h2>8. Browser storage, demo data and notifications</h2>
        <p>The local demo stores fictional sample records in the browser on that device; do not enter real member, visitor or financial information into a demo. Production records are served from the configured church workspace. A user who enables web push may receive notices on a device; notification text can be visible on a lock screen, so the church should not send sensitive pastoral or financial details through push messages. Users can withdraw browser notification permission in device settings.</p>
        <p>Use the sign-out control on shared devices. IHTCMS also ends a production session after 15 minutes without activity in that browser tab; this does not replace the church's device-security or account-recovery policies.</p>
      </section>

      <section>
        <h2>9. Applicable law and changes</h2>
        <p>This notice must be reviewed for [jurisdiction and applicable privacy law(s)] and updated if the church's purposes, integrations, processors, data fields or retention practices change. The church should record its approval date and publish a way to notify affected people of material changes.</p>
      </section>

      <section>
        <h2>10. Contact</h2>
        <p>Questions or privacy requests: [privacy contact / role], [postal address], [email], [telephone]. Complaints may also be directed to [applicable regulator or supervisory body, if required by local law].</p>
      </section>
    </LegalPage>
  );
}
