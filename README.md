# IHTCMS — In His Time Ministry Church Management System

IHTCMS is a responsive church operations workspace for membership, attendance, programmes, finance, sermons, visitor care, announcements, reporting and settings. The live workspace uses Supabase Auth and the isolated `ihtcms` PostgreSQL schema; the signed-in Super Admin can manage church access through the UI.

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
- Super Admin user access: create accounts, assign a church role, remove/restore IHTCMS access and prevent removal of the last active Super Admin.
- First-sign-in password change for newly created accounts, plus password change at any time while signed in.
- Navy-blue and gold palette, dark/light theme preference, slightly larger typography and icons.

The Super Admin flow shows a randomly generated temporary password once for a new Auth identity. Share it securely; no invitation email is sent by IHTCMS. If an email already belongs to the shared Supabase Auth project, IHTCMS can associate the existing identity without changing its password or other app access. Removing access deactivates that person's IHTCMS church role—it does not delete the shared Supabase Auth identity. The last active Super Admin cannot be deactivated.

## Demo and production modes

Local development without Supabase configuration uses fictional sample records stored in that browser's `localStorage`. The demo role selector is a workflow preview only, not authentication or a security boundary. Do not enter real member information, pastoral notes, visitor contacts or financial records in demo mode.

Production uses Supabase Auth and the isolated `ihtcms` schema. The frontend uses only a Supabase publishable key; PostgreSQL row-level security is the authorization boundary. Super Admin user operations and password updates run through a JWT-protected Supabase Edge Function using server-side secrets. The service-role key is never placed in Vercel environment variables, source control or browser code.

Configure these Vercel environment variables for production:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
```

Supabase public sign-up remains disabled. The production deployment at `https://ihtcms.vercel.app` remains protected by Vercel SSO. Password changes update the Supabase Auth identity and may therefore apply to other connected apps that use the same identity. If a user cannot sign in, password recovery still requires the project administrator.

## Database and server-side function

IHTCMS database migrations are maintained in:

- `supabase/migrations/20261208022206_initial_church_management.sql`
- `supabase/migrations/20261208022216_add_requested_member_statuses.sql`
- `supabase/migrations/20261208022641_add_attendance_service_setup.sql`
- `supabase/migrations/20261208085440_add_security_event_logging.sql`
- `supabase/migrations/20261208085941_add_user_management_rpcs.sql`
- `supabase/migrations/20261208090207_scope_church_user_restore.sql`

The JWT-verified `ihtcms-user-admin` Edge Function source is in `supabase/functions/ihtcms-user-admin/index.ts`. It checks active church membership, requires Super Admin for user administration, scopes changes to one church, and never globally deletes Supabase Auth users. The server-side service key is used only for Supabase Auth Admin operations. IHTCMS database reads and writes use the caller's JWT and narrow, role-checked SECURITY DEFINER RPCs; the function does not need `service_role` access to the `ihtcms` schema or tables. Do not copy a service key into client or Vercel settings.

IHTCMS tables and functions live in a separate `ihtcms` schema to avoid collisions with existing `public` application tables. The selected Supabase project is shared with ShopFloorPOS and other applications; the IHTCMS migrations leave their public tables and shared Auth settings intact. The church and confirmed Super Admin are already provisioned. No member, visitor, attendance or financial records have been imported. The user has confirmed the live system opens and works; comprehensive role-by-role browser tests remain part of rollout validation.

Review [deployment guidance](docs/deployment.md) for Supabase/Vercel safety notes and [user guide](docs/user-guide.md) for daily workflows.

## Documentation

- [User guide](docs/user-guide.md)
- [Architecture, models and implementation recommendations](docs/recommendations.md)
- [Deployment and production readiness](docs/deployment.md)

## Tech

Next.js App Router, React, TypeScript, responsive CSS, Supabase Auth, PostgreSQL row-level security and a JWT-verified Supabase Edge Function.
