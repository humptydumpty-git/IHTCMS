# IHTCMS — In His Time Ministry Church Management System

IHTCMS is a responsive, installable church operations workspace for membership, attendance, programmes, finance, sermons, visitor care, announcements, reporting and settings. The live workspace uses Supabase Auth and the isolated `ihtcms` PostgreSQL schema. Admins and Super Admins can manage ordinary church access; only Super Admins can grant or manage Super Admin access.

## Start locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Without Supabase variables in local development, the app opens the fictional browser-only demo.

```bash
npm run typecheck
npm run build
```

## Features

- Church member register, household links, requested membership statuses and restricted pastoral notes.
- Service templates, attendance headcounts, individual check-ins and service-scoped Usher assignments.
- Calendar/list programmes, basic income/expense ledger, sermon archive, visitor follow-up and announcements.
- Role-aware navigation, CSV exports and audit history for sensitive records and account/security events.
- Role-scoped announcement targeting, opt-in web push, 24-hour and 1-hour programme reminders, and a login-time briefing of new/relevant announcements and upcoming preparation.
- Admin/Super-Admin user access, role-checked provisioning, audited deactivation/restoration and protection of the last active Super Admin.
- First-sign-in password change for newly created accounts, plus password change at any time while signed in.
- Original green-and-gold light palette by default, navy dark/night theme, 16 px body text and 44 px minimum touch targets.
- PWA installation on laptops, phones and tablets, with an offline shell that does not cache private records.

A new account receives a randomly generated temporary password shown once. Share it securely; no invitation email is sent by IHTCMS. If an email already belongs to the shared Supabase Auth project, IHTCMS can associate the existing identity without changing its password or other app access. Removing access deactivates that person's IHTCMS church role—it does not delete the shared Supabase Auth identity. The last active Super Admin cannot be deactivated.

## Demo and production modes

Local development without Supabase configuration uses fictional sample records stored in that browser's `localStorage`. The demo role selector is a workflow preview only, not authentication or a security boundary. Do not enter real member information, pastoral notes, visitor contacts or financial records in demo mode.

Production uses Supabase Auth and the isolated `ihtcms` schema. The frontend uses only a Supabase publishable key; PostgreSQL row-level security is the authorization boundary. Admin/Super-Admin user provisioning runs through a JWT-protected Supabase Edge Function with server-side secrets; only Super Admins can grant/manage Super Admin access. The service-role key is never placed in Vercel environment variables, source control or browser code.

Configure these Vercel environment variables (the VAPID key is browser-safe):

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
NEXT_PUBLIC_WEB_PUSH_VAPID_PUBLIC_KEY=
```

Store `WEB_PUSH_VAPID_PRIVATE_JWK`, `WEB_PUSH_VAPID_PUBLIC_KEY` and `WEB_PUSH_VAPID_SUBJECT` only in Supabase Edge Function secrets. The dispatch token lives in Supabase Vault and is forwarded by the scheduled `pg_cron` job; never put it or the VAPID private key in Vercel or source control.

Supabase public sign-up remains disabled. The production deployment at `https://ihtcms.vercel.app` remains protected by Vercel SSO. Password changes update the Supabase Auth identity and may therefore apply to other connected apps that use the same identity. If a user cannot sign in, password recovery still requires the project administrator.

## Database and server-side function

IHTCMS database migrations are maintained in:

- `supabase/migrations/20261208022206_initial_church_management.sql`
- `supabase/migrations/20261208022216_add_requested_member_statuses.sql`
- `supabase/migrations/20261208022641_add_attendance_service_setup.sql`
- `supabase/migrations/20261208085440_add_security_event_logging.sql`
- `supabase/migrations/20261208085941_add_user_management_rpcs.sql`
- `supabase/migrations/20261208090207_scope_church_user_restore.sql`
- `supabase/migrations/20261208122036_role_scoped_notifications_and_admin_access.sql`
- `supabase/migrations/20261208122421_reconcile_programme_reminder_fanout.sql`

The JWT-verified `ihtcms-user-admin` Edge Function source is in `supabase/functions/ihtcms-user-admin/index.ts`. It checks active church membership, permits Admins and Super Admins to manage ordinary access, restricts Super Admin access changes to Super Admins, scopes changes to one church, and never globally deletes Supabase Auth users. The server-side service key is used only for Supabase Auth Admin operations. IHTCMS database reads and writes use the caller's JWT and narrow, role-checked SECURITY DEFINER RPCs; the function does not need `service_role` access to the `ihtcms` schema or tables. The secret-gated `ihtcms-push-dispatch` function uses the anon key and narrow worker RPCs; see [deployment guidance](docs/deployment.md) for Vault/VAPID configuration. Do not copy a service key into client or Vercel settings.

IHTCMS tables and functions live in a separate `ihtcms` schema to avoid collisions with existing `public` application tables. The selected Supabase project is shared with ShopFloorPOS and other applications; the IHTCMS migrations leave their public tables and shared Auth settings intact. The church and confirmed Super Admin are already provisioned. No member, visitor, attendance or financial records have been imported. The user has confirmed the live system opens and works; comprehensive role-by-role browser tests remain part of rollout validation.

Review [deployment guidance](docs/deployment.md) for Supabase/Vercel safety notes and [user guide](docs/user-guide.md) for daily workflows.

## Documentation

- [User guide](docs/user-guide.md)
- [Architecture, models and implementation recommendations](docs/recommendations.md)
- [Deployment and production readiness](docs/deployment.md)

## Tech

Next.js App Router, React, TypeScript, responsive CSS, installable PWA/service worker, Supabase Auth, PostgreSQL row-level security and Supabase Edge Functions.
