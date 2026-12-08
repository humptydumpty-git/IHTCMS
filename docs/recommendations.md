# IHTCMS — architecture & recommendations

This plan follows the attached *Church Management System Analysis & Design Brief* (7 December 2026). It deliberately prioritizes the core five modules and includes high-value visitor follow-up, announcements, reports, roles and auditability without turning the MVP into a full accounting or marketing platform.

## 1. Scope and current state

### Included in the browser prototype

- Responsive workspace for member records, attendance, annual programme, basic income/expense tracking and sermon history.
- High-value additions: visitor follow-up, internal announcements, summary reports and audit history.
- Fictional seed data, CSV exports, a role-preview switcher and browser-local persistence for demonstrating workflows.
- `ChurchState` domain interfaces in `lib/types.ts` and a tenant-aware PostgreSQL model in `supabase/migrations/202612080001_initial_church_management.sql`.

### Not yet production functionality

The prototype has no real sign-in, server API, remote persistence, tenant bootstrap, storage bucket, email/SMS sender or server-enforced authorization. Its local role preview is for walkthroughs only. Do not use real personal, pastoral, visitor or giving data until the production-readiness checklist is complete.

## 2. Recommended architecture

1. **Web app:** Next.js App Router / React, responsive progressive enhancement. Treat the current local-storage data layer as a demo adapter only.
2. **Authentication:** Supabase Auth, invitation-based staff onboarding, verified email and MFA for Super Admin, Pastor and Treasurer accounts. Turn off open sign-up unless leadership approves it.
3. **Backend:** authenticated server actions or route handlers for sensitive operations; validate input, membership and role on every request. Do not trust a role selected by a browser.
4. **Database:** PostgreSQL on a dedicated Supabase project. Every church-owned row carries `church_id`; use composite foreign keys and RLS to enforce tenant boundaries.
5. **Storage:** private Supabase Storage bucket for future sermon media, with signed URLs and size/type limits. Keep a media inventory and retention policy.
6. **Hosting:** Vercel for the Next.js front end, Supabase for Auth/Postgres/Storage. Review data-region, latency, residency and recovery requirements with church leadership before choosing a region.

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

The prototype's TypeScript `Member.notes` field exists for demo convenience; in the production schema it is intentionally separated into `pastoral_notes` with narrower RLS. The schema also provides restricted `attendance_member_lookup` and `finance_member_lookup` RPCs so Ushers/Treasurers do not need broad member-table reads.

## 4. Suggested access matrix

| Role | Typical access | Write scope |
| --- | --- | --- |
| Super Admin | All modules, users and church configuration | All approved operations; cannot bypass database audit controls |
| Pastor / Leadership | Overview, member directory, attendance, programme, sermons, visitors, announcements and reports | Sermons, programme, visitor care, notices and restricted pastoral notes; no finance ledger in the prototype |
| Church Admin / Secretary | Members, attendance, programme, visitors, announcements and basic reports | Member operations, attendance, programme, visitor follow-up and notices |
| Treasurer | Finance and reports; minimal member lookup for optional transaction links | Finance categories and transactions; no broad pastoral/member-note access |
| Usher / Attendance | Attendance for assigned services; minimal member names for check-in | Service-scoped attendance capture only |
| Ministry Leader | Assigned programme and notices | Programme items belonging to the ministry they lead |
| Viewer | Read-only overview, programme, sermons, published announcements and reports | None |

This is a recommended baseline, not a substitute for local leadership decisions. Apply and test the same policy in database RLS and server-side authorization. The SQL migration includes role policies, a restricted attendance lookup RPC, service assignments, and isolated pastoral notes. Validate the policies with real non-admin test accounts before importing data.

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

Connect Supabase Auth and Postgres; implement server-side reads/writes; create tenant bootstrap and role-management procedures; validate RLS; add secure session handling; run import/export tests; train an Admin, Usher and Treasurer; pilot with anonymised data before a small live cohort.

### Phase 2 — recommended additions

Add ministry/cell assignments, visitor consent and follow-up reminders, richer attendance/membership/giving trends, and an announcement workflow. Add email/SMS only after provider, cost, consent, opt-out and message-approval policies are agreed.

### Phase 3 — optional extensions

Add event RSVP and capacity, sermon media storage, volunteer rosters, and (only after the internal workflow is stable) a member self-service portal. Add each only where there is a named owner and a measured pastoral/operational need.

## 7. Production acceptance checklist

- [ ] Supabase project is dedicated to IHTCMS and a suitable region/plan has been chosen.
- [ ] Migration reviewed and applied through version-controlled migrations.
- [ ] First church and Super Admin bootstrapped server-side; no service-role secret in the browser.
- [ ] Sign-in, invitation, MFA and account recovery tested.
- [ ] RLS tests pass for all roles and two separate church tenants, including attempted cross-tenant reads/writes.
- [ ] Pastor note, Treasurer lookup and Usher assigned-service boundaries are verified.
- [ ] Audit events are generated for critical writes and avoid logging sensitive values.
- [ ] Backups, retention and a successful restore drill are documented.
- [ ] Privacy notice, consent, data-retention, incident-response and data-export procedures are approved.
- [ ] Pilot users are trained; finance totals reconciled; paper/spreadsheet fallback is available.
- [ ] Vercel production environment variables and Auth redirect URLs are set and reviewed.

## 8. Open questions for church leadership

1. Is the system for one congregation or multiple campuses/branches?
2. What are the official service types, reporting/fiscal year and finance categories?
3. Should visitors opt into follow-up by phone, email or WhatsApp, and how is consent recorded?
4. Which fields may a Church Admin view, and who may view/edit pastoral notes?
5. What attendance reports are needed: total only, adults/children, first-time visitors, named check-ins, or all of these?
6. What member records may be imported, and what is the retention process for inactive/transferred/deceased records?
