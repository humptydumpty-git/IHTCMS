# IHTCMS — architecture & recommendations

This plan follows the attached *Church Management System Analysis & Design Brief* (7 December 2026). It deliberately prioritizes the core five modules and includes high-value visitor follow-up, announcements, reports, roles and auditability without turning the MVP into a full accounting or marketing platform.

## 1. Scope and current state

### Production baseline implemented

- Responsive modules for members, attendance, programme, basic finance, physical inventory, sermons, visitors, announcements, reports and settings.
- Supabase password sign-in, persistent sessions, authenticated reads/writes, role-aware navigation and database-enforced row-level security.
- A separate `ihtcms` schema with tenant-scoped relations, row-level security, audit triggers, restricted lookup/aggregate functions and safe visitor conversion.
- The requested member statuses: Active, Inactive, Transferred, Deceased, Left, Dead, No more with us and Travelled.
- Default finance categories and service templates on church provisioning; a Super Admin/Admin workflow to assign Ushers to service templates.
- Original green-and-gold palette as the default light theme, navy reserved for the dark/night toggle, 16 px body text, 44 px minimum touch targets, CSV exports and responsive production access/error screens.
- Installable PWA manifest and offline shell that never caches private API responses. The install control appears only when the browser offers a native install prompt (or on iOS with manual instructions); dismissing the prompt suppresses another prompt for 30 days.
- Weekly, monthly and yearly member-change reporting; monthly attendance and income summaries; service counts by the optional responsible-person field; separate preacher and attendance-recorder counts; and a clearly defined punctuality measure. Historical member status events begin at rollout, not retroactively.
- Church physical-inventory register with quantity, location, condition, status, optional value, search, CSV export and role-scoped access.
- Separate username, first name and last name fields for account setup and profile editing; production sessions end after 15 minutes without activity and require a fresh sign-in.
- Draft `/privacy` and `/terms` pages plus editable constitution and ethics/code-of-conduct drafts. The signed-in Governance workspace makes those drafts available to every church role, alongside separate church-facing rollout recommendations and this IHTCMS architecture plan, with individual Markdown downloads and a ZIP bundle. The drafts contain placeholders and are not approved policies until the Church completes local review.
- Admin/Super Admin UI to create users and manage ordinary church access; only Super Admins can grant or manage Super Admin access. The last active Super Admin is protected. New users change their generated temporary password at first sign-in and may change it later.
- Role-targeted announcement pushes, 24-hour and 1-hour programme reminders, opt-in device subscriptions and a role-relevant login briefing.
- Supabase Edge Function for Auth Admin operations with gateway JWT verification disabled for browser CORS preflights; every POST bearer token is independently verified with Supabase Auth before role checks or privileged work. Searchable/exportable audit access and sign-in, password and user-access audit events are implemented.
- Fictional browser-local demo remains available only in local development without Supabase configuration. Production shows a setup notice rather than falling back to demo data.

### Remaining onboarding and rollout work

The user selected an existing Supabase project shared with another application. IHTCMS is isolated in its own schema; the existing public/GraphQL API schemas and shared Auth settings were preserved. IHTCMS migrations are applied and version-tracked; the `ihtcms-user-admin` handler independently validates bearer tokens because gateway JWT verification is disabled to permit browser OPTIONS preflights. The secret-gated push dispatcher is active, and a `pg_cron`/`pg_net` worker schedule runs each minute. Vercel SSO remains enabled; the public VAPID key is configured for production/preview builds.

The initial church and confirmed Super Admin are provisioned in the selected live project; identifiers are intentionally omitted from source control. The user confirmed the earlier live baseline opens and works. No member, visitor, attendance or financial records have been imported. New user accounts, Admin/Super-Admin-scoped access removal/restoration, first-login password changes, ongoing password changes, audit access, login briefings and light/dark theme are implemented. Web-push configuration is in place, but a real device delivery and role-by-role browser test remain rollout checks. Public sign-up, IHTCMS email invitations, locked-out user recovery, sermon media storage, email/SMS delivery and ministry management screens are not included.

## 2. Recommended architecture

1. **Web app:** Next.js App Router / React. The route uses the browser-only demo locally and the Supabase-backed production app when configured; production has a fail-closed setup state.
2. **Authentication:** Supabase Auth password sign-in with public sign-up disabled. The shared project configuration is unchanged. Admins and Super Admins can add ordinary IHTCMS users through a server-side Edge Function that verifies each POST bearer token with Supabase Auth; gateway JWT verification is disabled only so browser OPTIONS preflights can reach the handler. Only a Super Admin can grant or manage Super Admin access. New identities use a generated temporary password and are forced to change it at first sign-in. Consider MFA for privileged roles. Password changes affect the shared Auth identity across connected apps.
3. **Backend and authorization:** the browser Supabase client uses only a publishable key; PostgreSQL RLS enforces church membership and write scope. Sensitive operations use narrow SECURITY DEFINER RPCs. The Edge Function uses its server-side service key only for Auth Admin calls; IHTCMS data mutations use the authenticated caller's JWT, and `service_role` has no direct IHTCMS schema/table grants. Never trust the role selector as authorization and never ship a service-role key to the browser.
4. **Database:** PostgreSQL in the existing user-selected Supabase project, with IHTCMS objects isolated in `ihtcms`. Every church-owned row carries `church_id`; composite foreign keys and RLS enforce tenant boundaries. Consider a dedicated Supabase project later if separation, independent Auth or backup ownership becomes a priority.
5. **Storage:** private Supabase Storage bucket for future sermon media, with signed URLs and size/type limits. Keep a media inventory and retention policy.
6. **Hosting:** Vercel for the Next.js front end and Supabase for Auth/Postgres. The current production alias stays SSO-protected. Review data-region, latency, residency and recovery requirements before widening access.

## 3. Data models

The migration contains the core models plus the recommended follow-on entities:

| Area | Models | Key relationships / intent |
| --- | --- | --- |
| Tenant & identity | `churches`, `profiles`, `user_church_roles` | A profile can hold one or more church-scoped roles; each tenant row includes `church_id`. |
| Membership | `households`, `members`, `pastoral_notes` | Members may link to households. Pastoral notes are separate so non-pastoral roles do not inherit those columns. Members are archived/statused rather than physically erased. |
| Services & attendance | `services`, `service_user_assignments`, `attendance_sessions`, `attendance_records` | A reusable service template may have date-specific sessions. Sessions support anonymous counts or individual check-ins; service leader/responsible person is optional and separate from the attendance recorder. Usher assignments are service-scoped. |
| Annual programme | `programme_items`, `ministries`, `ministry_memberships` | Items can be owned by a ministry and responsible member/user. Ministry leaders should manage only their assigned ministry. |
| Finance | `financial_categories`, `financial_transactions` | Income and expense entries reference a category and may link a member/service. Amounts are positive; use void/reversal workflows instead of deleting posted entries. |
| Sermons | `sermons`, `sermon_media` | Sermons keep the speaker name even for guests; optional member, service, scripture, tags and media link are supported. |
| Visitor care | `visitors` | Optional contacts, consent/preferences, follow-up state and conversion link to a member. Capture only information a guest agrees to share. |
| Communication | `announcements`, private `push.subscriptions`, `push.notification_jobs`, `push.notification_deliveries` | Role-scoped notices and opt-in device pushes; programme reminders are scheduled 24 hours and 1 hour before events, with a login briefing for new/relevant announcements and upcoming preparation. Private device keys are not exposed through the IHTCMS API schema. |
| Future programme tools | `event_registrations`, `volunteer_assignments` | Phase 3 RSVP/capacity and serving-roster support. These are modelled but not exposed in the MVP UI. |
| Assets and status history | `inventory_items`, `member_status_history` | Inventory is church-scoped and auditable; the history table captures future member-status transitions, with a rollout baseline rather than invented historical events. |
| Accountability | `audit_logs` | Sensitive member/finance/inventory changes record actor, action and changed-column names—not full private row snapshots. |

The TypeScript `Member.notes` field remains for demo compatibility; production pastoral notes are stored in the separate `pastoral_notes` table with narrower RLS. The schema provides restricted `attendance_member_lookup`, `finance_member_lookup`, aggregate finance/member functions and an admin-only usher lookup so Ushers/Treasurers do not need broad member-table reads.

## 4. Suggested access matrix

| Role | Typical access | Write scope |
| --- | --- | --- |
| Super Admin | All modules, church configuration, user access and audit history | All approved operations; creates/assigns users, including Super Admins; deactivates/restores church access; cannot remove the last active Super Admin. |
| Pastor / Leadership | Overview, member directory, attendance, programme, sermons, visitors, announcements, reports and read-only inventory | Sermons, programme, visitor care, notices and restricted pastoral notes; month-level finance aggregates only, not the ledger |
| Church Admin / Secretary | Members, attendance, programme, visitors, announcements, Church users, reports and inventory | Member operations, attendance, programme, visitor follow-up, notices and inventory; may add users and manage ordinary access, but cannot grant/manage Super Admin access |
| Treasurer | Finance, reports, inventory and minimal member lookup for optional transaction links | Finance categories/transactions and inventory; no broad pastoral/member-note access |
| Usher / Attendance | Attendance for assigned services; minimal member names for check-in | Service-scoped attendance capture only |
| Ministry Leader | Assigned programme and notices | Programme items belonging to the ministry they lead |
| Viewer | Read-only overview, programme, sermons, published announcements and reports | None |

This is a recommended baseline, not a substitute for local leadership decisions. Database RLS is authoritative; the browser UI is only a usability layer. The migrations include role policies, restricted lookup RPCs, service assignments and isolated pastoral notes. Validate every policy with real non-admin test accounts before importing data.

## 5. High-value recommendations

### Essential before first pilot

- **Agree the operating model:** confirm church name/branches, who owns each module, service types, ministry names, membership states, consent language, reporting cadence and local currency.
- **Identity and recovery:** use named staff accounts created by a Super Admin, share temporary credentials securely, require first-login password changes, use MFA for privileged roles, least privilege and a documented locked-out recovery process. Do not share accounts. Password changes apply to the shared Supabase Auth identity. Username, first name and last name are stored independently; no combined account display/greeting name is generated. Existing profiles are not heuristically split—each existing user should enter their own separate fields in Profile.
- **Privacy by design:** collect only what supports church operations or pastoral care; make optional fields genuinely optional; explain why phone/email is collected; define access, correction, export and deletion/retention processes. Review applicable Ghanaian data-protection obligations with qualified local advice before launch.
- **Auditability:** keep finance/member changes attributable, timestamped and tamper-resistant. Avoid logging full notes, donor identities or phone numbers. For finance, preserve history through void/reversal rather than hard delete and consider a two-person monthly review.
- **Data migration:** clean duplicate names/phone numbers and obtain leadership sign-off before importing spreadsheets. Pilot with fictional or anonymised records first.
- **Backups:** enable database backups/PITR appropriate to the selected Supabase plan; schedule encrypted exports if required; document a restore owner and run a restore drill. A backup that has not been restored is unproven.
- **Access review:** review active staff and their roles quarterly and whenever a volunteer leaves. Restrict usher access to assigned services and pastoral notes to pastoral leadership.

### Important UX and operational decisions

- Support headcount and individual check-in as distinct attendance modes; never infer named attendance from an aggregate count.
- Distinguish visitors from members, keep follow-up status and explicit contact preferences, and avoid automating messages before consent and tone are agreed.
- Use GHS as the initial sample currency, but confirm the church's accounting currency and fiscal year before production reports.
- Define how a household is represented and how family links change when members move or a relationship changes.
- Keep basic finance as requested. Do not build a substitute for double-entry accounting, payroll, tax or statutory reporting without a separately approved scope and finance specialist.
- For offline attendance, queue only minimum data, encrypt locally where possible, show a clear pending/synced state and define conflict handling before enabling it with real records.
- **Read reporting definitions before interpreting totals:** the membership trend counts new-member records and status transitions recorded since rollout; it does not use older member-since dates to invent historical changes. Status history begins at the new baseline, so earlier departures/reactivations are not reconstructed. “Punctual” means a timestamped individual check-in at or before the service's saved start time, with no grace period; headcount-only sessions are excluded. The Church may choose a grace period and document it before adopting the report formally.
- Monthly attendance is the sum of service-session counts for the selected month (the same person may appear in more than one service); income/expense comes from non-voided ledger entries or an authorised month-level aggregate. Reconcile totals with source records before publishing.
- Service responsibility is optional and recorded independently from who captures attendance. Ask users to enter a responsible leader on new session records if service counts by person are required; existing sessions remain unassigned unless reviewed.
- Inventory is a stewardship register, not a depreciation ledger, barcode workflow or proof of ownership. Assign a stocktake owner, record custodian/location carefully, and document additions, repairs, transfers and disposals.
- Keep the desktop install affordance quiet: show it only when the browser reports a native install opportunity, suppress a dismissed prompt for 30 days, and retain manual guidance only for iOS devices that lack the browser prompt.
- The 15-minute idle sign-out is a browser-session safeguard, not a replacement for device lock, MFA, access review or a shared-device policy.
- Adopt the privacy/terms drafts and constitution/ethics drafts only after replacing placeholders, approving retention and complaint processes, and receiving qualified local legal and church-governance review.

## 6. Suggested roadmap

### Phase 0 — leadership discovery & pilot plan

Confirm local workflows, roles, service/campus needs, data retention and report formats. Assign an owner for each dataset. Agree pass/fail criteria for the first pilot: register accuracy, service attendance reconciliation, finance review and ability to restore a backup.

### Phase 1 — MVP production hardening

The first church/Super Admin bootstrap, tenant-scoped Admin/Super-Admin user administration and password self-service are implemented. Verify sign-in and RLS using separate accounts for every role and a second test tenant, and manually exercise new-user creation, forced password change, Admin/Super-Admin authorization boundaries, access removal/restoration and last-Super-Admin protection. Password recovery for locked-out users still needs a documented project-admin workflow. Run import/export and backup-restore tests; train an Admin, Usher and Treasurer; pilot with anonymised data before a small live cohort.

### Phase 2 — recommended additions

The current release adds period-based membership/attendance reporting, per-person service activity, punctuality rules, inventory tracking, split account names and idle sign-out. Next consider ministry/cell assignments, visitor consent and follow-up reminders, richer reconciliation/exports, and an approved historical import if trustworthy source dates exist. Role-targeted announcement pushes and programme reminders are implemented; consider email/SMS only after provider, cost, consent, opt-out and message-approval policies are agreed.

### Phase 3 — optional extensions

Add event RSVP and capacity, sermon media storage, volunteer rosters, and (only after the internal workflow is stable) a member self-service portal. Add each only where there is a named owner and a measured pastoral/operational need.

## 7. Production acceptance checklist

- [x] IHTCMS is isolated in the user-selected existing Supabase project; shared Auth/database/backup implications are documented. Consider a dedicated project later if independent ownership or recovery is required.
- [x] Version-tracked IHTCMS migrations are applied; the schema is isolated from existing `public` tables and existing API schemas were retained.
- [x] Live IHTCMS browser access to the `ihtcms` schema was confirmed by the user; shared `public` and `graphql_public` API schemas were retained.
- [x] First church and Super Admin bootstrapped; no service-role secret in the browser or Vercel.
- [x] Supabase public sign-up remains disabled; Vercel has only browser-safe Supabase configuration and the public VAPID key. Private/service secrets remain in Supabase.
- [x] Admin/Super-Admin user administration, first-login password change, ongoing password change, IHTCMS access removal/restoration and last-Super-Admin guard are implemented through a JWT-verified server function.
- [x] Installable PWA, green/gold default palette, navy dark mode, 16 px body text and 44 px minimum touch targets are implemented.
- [x] Role-scoped announcement push, 24-hour/1-hour programme reminders, login briefing, Vault-backed worker authorization and a scheduled push dispatcher are configured; a real opted-in device delivery remains unverified.
- [ ] Manually test user creation, temporary-password handoff, forced password change, removal/restoration and last-Super-Admin protection with separate accounts. Invitation email, MFA and locked-out recovery UI are not included.
- [ ] RLS tests pass for all roles and two separate church tenants, including attempted cross-tenant reads/writes.
- [ ] Pastor-note, Treasurer lookup and Usher assigned-service boundaries are verified with live test accounts.
- [x] Audit-event triggers and account/security logging are implemented without recording passwords or tokens.
- [ ] Verify every expected audit event with live test accounts and confirm sensitive values are absent.
- [ ] Backups, retention and a successful restore drill are documented.
- [ ] Privacy notice, consent, data-retention, incident-response and data-export procedures are approved.
- [ ] Pilot users are trained; finance totals reconciled; paper/spreadsheet fallback is available.
- [x] Vercel production environment variables are set and SSO protection is preserved; shared Supabase Auth redirect settings were left unchanged.

## 8. Open questions for church leadership

1. Is the system for one congregation or multiple campuses/branches?
2. What are the official service types, reporting/fiscal year and finance categories?
3. Should visitors opt into follow-up by phone, email or WhatsApp, and how is consent recorded?
4. Which fields may a Church Admin view, and who may view/edit pastoral notes?
5. What attendance reports are needed: total only, adults/children, first-time visitors, named check-ins, or all of these?
6. What member records may be imported, and what is the retention process for inactive/transferred/deceased records?
