# IHTCMS — architecture & recommendations

This plan follows the attached *Church Management System Analysis & Design Brief* (7 December 2026). It deliberately prioritizes the core five modules and includes high-value visitor follow-up, announcements, reports, roles and auditability without turning the MVP into a full accounting or marketing platform.

## 1. Scope and current state

### Production baseline implemented

- Responsive modules for members, attendance, programme, basic finance, sermons, visitors, announcements, reports and settings.
- Supabase password sign-in, persistent sessions, authenticated reads/writes, role-aware navigation and database-enforced row-level security.
- A separate `ihtcms` schema with 22 tables, 54 RLS policies, tenant-scoped relations, audit triggers, restricted lookup/aggregate functions and safe visitor conversion.
- The requested member statuses: Active, Inactive, Transferred, Deceased, Left, Dead, No more with us and Travelled.
- Default finance categories and service templates on church provisioning; a Super Admin/Admin workflow to assign Ushers to service templates.
- Green-and-gold church palette, CSV exports and responsive production sign-in/access/error screens.
- Fictional browser-local demo remains available only in local development without Supabase configuration. Production shows a setup notice rather than falling back to demo data.

### Remaining onboarding and rollout work

The user selected an existing Supabase project shared with ShopFloorPOS. IHTCMS is isolated in its own schema and the existing public/GraphQL API schemas and Auth settings were preserved. The three IHTCMS migrations have been applied, and the Vercel production environment uses only a public publishable key. The Vercel project remains SSO-protected.

The initial church and confirmed Super Admin have been provisioned in the selected live Supabase project using the guarded procedure in `docs/deployment.md`; tenant and account identifiers are intentionally omitted from source control. No member, visitor, attendance or financial records have been imported. A read-only live PostgreSQL RLS simulation for the Super Admin succeeded, but effective PostgREST exposure, actual sign-in and role-by-role browser checks still need verification. Public self-sign-up, invitation/role management UI, password recovery, sermon storage, email/SMS delivery and ministry management screens are not included.

## 2. Recommended architecture

1. **Web app:** Next.js App Router / React. The route uses the browser-only demo locally and the Supabase-backed production app when configured; production has a fail-closed setup state.
2. **Authentication:** Supabase Auth password sign-in with public sign-up disabled. The current shared project configuration was left unchanged; use dashboard-created/invited accounts and consider MFA for Super Admin, Pastor and Treasurer.
3. **Backend and authorization:** the browser Supabase client uses only a publishable key; PostgreSQL RLS enforces church membership and write scope. Sensitive operations use narrow SECURITY DEFINER RPCs. Never trust the role selector as authorization and never ship a service-role key to the browser.
4. **Database:** PostgreSQL in the existing user-selected Supabase project, with IHTCMS objects isolated in `ihtcms`. Every church-owned row carries `church_id`; composite foreign keys and RLS enforce tenant boundaries. Consider a dedicated Supabase project later if separation, independent Auth or backup ownership becomes a priority.
5. **Storage:** private Supabase Storage bucket for future sermon media, with signed URLs and size/type limits. Keep a media inventory and retention policy.
6. **Hosting:** Vercel for the Next.js front end and Supabase for Auth/Postgres. The current production alias stays SSO-protected. Review data-region, latency, residency and recovery requirements before widening access.

## 3. Data models

The migration contains the core models plus the recommended follow-on entities:

| Area | Models | Key relationships / intent |
| --- | --- | --- |
| Tenant & identity | `churches`, `profiles`, `user_church_roles` | A profile can hold one or more church-scoped roles; each tenant row includes `church_id`. |
| Membership | `households`, `members`, `pastoral_notes` | Members may link to households. Pastoral notes are separate so non-pastoral roles do not inherit those columns. Members are archived/statused rather than physically erased. |
| Services & attendance | `services`, `service_user_assignments`, `attendance_sessions`, `attendance_records` | A reusable service template may have date-specific sessions. Sessions support anonymous counts or individual check-ins; usher assignments are service-scoped. |
| Annual programme | `programme_items`, `ministries`, `ministry_memberships` | Items can be owned by a ministry and responsible member/user. Ministry leaders should manage only their assigned ministry. |
| Finance | `financial_categories`, `financial_transactions` | Income and expense entries reference a category and may link a member/service. Amounts are positive; use void/reversal workflows instead of deleting posted entries. |
| Sermons | `sermons`, `sermon_media` | Sermons keep the speaker name even for guests; optional member, service, scripture, tags and media link are supported. |
| Visitor care | `visitors` | Optional contacts, consent/preferences, follow-up state and conversion link to a member. Capture only information a guest agrees to share. |
| Communication | `announcements` | Internal noticeboard with audience, publish status and visibility dates. External delivery is a later feature. |
| Future programme tools | `event_registrations`, `volunteer_assignments` | Phase 3 RSVP/capacity and serving-roster support. These are modelled but not exposed in the MVP UI. |
| Accountability | `audit_logs` | Sensitive member/finance changes record actor, action and changed-column names—not full private row snapshots. |

The TypeScript `Member.notes` field remains for demo compatibility; production pastoral notes are stored in the separate `pastoral_notes` table with narrower RLS. The schema provides restricted `attendance_member_lookup`, `finance_member_lookup`, aggregate finance/member functions and an admin-only usher lookup so Ushers/Treasurers do not need broad member-table reads.

## 4. Suggested access matrix

| Role | Typical access | Write scope |
| --- | --- | --- |
| Super Admin | All modules and church configuration | All approved operations; cannot bypass database audit controls. User invitations/role provisioning remain an administrative procedure outside the UI. |
| Pastor / Leadership | Overview, member directory, attendance, programme, sermons, visitors, announcements and reports | Sermons, programme, visitor care, notices and restricted pastoral notes; month-level finance aggregates only, not the ledger |
| Church Admin / Secretary | Members, attendance, programme, visitors, announcements and basic reports | Member operations, attendance, programme, visitor follow-up and notices |
| Treasurer | Finance and reports; minimal member lookup for optional transaction links | Finance categories and transactions; no broad pastoral/member-note access |
| Usher / Attendance | Attendance for assigned services; minimal member names for check-in | Service-scoped attendance capture only |
| Ministry Leader | Assigned programme and notices | Programme items belonging to the ministry they lead |
| Viewer | Read-only overview, programme, sermons, published announcements and reports | None |

This is a recommended baseline, not a substitute for local leadership decisions. Database RLS is authoritative; the browser UI is only a usability layer. The migrations include role policies, restricted lookup RPCs, service assignments and isolated pastoral notes. Validate every policy with real non-admin test accounts before importing data.

## 5. High-value recommendations

### Essential before first pilot

- **Agree the operating model:** confirm church name/branches, who owns each module, service types, ministry names, membership states, consent language, reporting cadence and local currency.
- **Identity and recovery:** use invitation-based staff accounts, MFA for privileged roles, least privilege, session expiry and a documented account-recovery path. Do not share accounts.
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

## 6. Suggested roadmap

### Phase 0 — leadership discovery & pilot plan

Confirm local workflows, roles, service/campus needs, data retention and report formats. Assign an owner for each dataset. Agree pass/fail criteria for the first pilot: register accuracy, service attendance reconciliation, finance review and ability to restore a backup.

### Phase 1 — MVP production hardening

Finish the first church/Super Admin bootstrap, verify PostgREST schema exposure, and test sign-in and RLS using separate accounts for every role and a second test tenant. Add invitation, role-provisioning and password-recovery workflows through a trusted server-side/admin path. Run import/export and backup-restore tests; train an Admin, Usher and Treasurer; pilot with anonymised data before a small live cohort.

### Phase 2 — recommended additions

Add ministry/cell assignments, visitor consent and follow-up reminders, richer attendance/membership/giving trends, and an announcement workflow. Add email/SMS only after provider, cost, consent, opt-out and message-approval policies are agreed.

### Phase 3 — optional extensions

Add event RSVP and capacity, sermon media storage, volunteer rosters, and (only after the internal workflow is stable) a member self-service portal. Add each only where there is a named owner and a measured pastoral/operational need.

## 7. Production acceptance checklist

- [x] IHTCMS is isolated in the user-selected existing Supabase project; shared Auth/database/backup implications are documented. Consider a dedicated project later if independent ownership or recovery is required.
- [x] Version-tracked IHTCMS migrations are applied; the schema is isolated from existing `public` tables and existing API schemas were retained.
- [ ] Confirm live PostgREST API access to `ihtcms` while retaining `public` and `graphql_public` before onboarding users.
- [x] First church and Super Admin bootstrapped; no service-role secret in the browser.
- [x] Supabase public sign-up remains disabled and Vercel production has only the URL and publishable key.
- [ ] Sign-in, invitations, MFA and account recovery tested. Invitation, MFA and recovery UI are not currently included.
- [ ] RLS tests pass for all roles and two separate church tenants, including attempted cross-tenant reads/writes.
- [ ] Pastor-note, Treasurer lookup and Usher assigned-service boundaries are verified with live test accounts.
- [ ] Audit events are verified for critical writes and contain no sensitive values.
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
