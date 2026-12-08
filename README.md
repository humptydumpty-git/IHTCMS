# IHTCMS — Church Management System

IHTCMS is a responsive church operations workspace built around the supplied Church Management System Analysis & Design Brief. It includes the five MVP areas—members, attendance, programme, basic finance and sermons—plus visitor follow-up, announcements, reports, role-aware navigation and audit history.

## Start locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. With no Supabase variables in local development, the app opens the fictional browser-only demo.

```bash
npm run typecheck
npm run build
```

## Modules

- **Overview:** membership and attendance totals, upcoming programmes, sermons and role-limited finance summary.
- **Members:** searchable register, add/edit/archive, household links, requested statuses, and restricted pastoral notes.
- **Attendance:** reusable service templates, service headcounts, member check-ins, service-scoped Usher assignments and CSV export.
- **Programme:** calendar/list views, ministry ownership, responsible people and event status.
- **Finance:** basic income/expense ledger and CSV summaries; not a replacement for double-entry accounting.
- **Sermons:** searchable messages, scripture references, tags and optional media URLs.
- **Visitors:** guest follow-up and controlled conversion to a member record.
- **Announcements:** draft/published/archived internal notices; email and SMS sending are not included.
- **Reports and Settings:** privacy-aware aggregates, exports, role guidance, profile settings and audit history.

Member statuses are **Active**, **Inactive**, **Transferred**, **Deceased**, **Left**, **Dead**, **No more with us**, and **Travelled**.

## Demo and production modes

Local development without Supabase configuration uses fictional sample records stored in that browser's `localStorage`. The demo role selector is for workflow previews only; it is not authentication and must never be treated as a security boundary. Do not enter real member information, pastoral notes, visitor contacts or financial records in demo mode.

In production, IHTCMS uses Supabase Auth and the isolated `ihtcms` PostgreSQL schema. The frontend uses only a Supabase publishable key; PostgreSQL row-level security is the authorization boundary. If production configuration is missing, the app displays a setup notice rather than falling back to the demo.

Configure these Vercel environment variables for the production environment:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
```

Never place a Supabase `service_role` or secret API key in `NEXT_PUBLIC_` variables or browser code. Supabase public sign-up remains disabled; accounts and church roles must be provisioned by an authorized administrator. The production deployment at `https://ihtcms.vercel.app` remains protected by Vercel SSO.

## Database

The schema and member-status changes are maintained in:

- `supabase/migrations/20261208022206_initial_church_management.sql`
- `supabase/migrations/20261208022216_add_requested_member_statuses.sql`
- `supabase/migrations/20261208022641_add_attendance_service_setup.sql`

The IHTCMS tables and functions live in a separate `ihtcms` schema to avoid collisions with existing `public` application tables. The selected Supabase project is shared with ShopFloorPOS and other applications; the migrations do not modify their public tables or Auth settings and append `ihtcms` to the authenticator role's schema list. Supabase's REST health metadata still reports only `public,graphql_public`, so confirm effective API exposure before onboarding anyone or importing records. Review [deployment guidance](docs/deployment.md) for the safety notes and initial administrator bootstrap.

## Documentation

- [User guide](docs/user-guide.md)
- [Architecture, models and implementation recommendations](docs/recommendations.md)
- [Deployment and production readiness](docs/deployment.md)

## Tech

Next.js App Router, React, TypeScript, responsive CSS, Supabase Auth and PostgreSQL with row-level security.
