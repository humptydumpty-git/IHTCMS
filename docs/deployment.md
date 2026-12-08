# Deployment & production-readiness

## Preview deployment

The repository is a Next.js app and can be deployed on Vercel using:

- Framework preset: **Next.js**
- Install command: `npm install`
- Build command: `npm run build`
- Root directory: repository root

The preview deployment is a **demo frontend only**. No user login, database API or production data source is configured. Each browser has its own local demo data.

## Before collecting real data

1. Provision a **new, dedicated Supabase project** for IHTCMS after agreeing who owns it and which region/plan is appropriate. Do not reuse an unrelated church or business database.
2. Review `supabase/migrations/202612080001_initial_church_management.sql` with a database engineer, then apply it to the new project using Supabase CLI/migrations. The file has not been run against the connected Supabase project.
3. Complete an onboarding/bootstrap process for the church and first Super Admin using a trusted server-side/service-role operation. Never put a Supabase `service_role` secret in browser code or a `NEXT_PUBLIC_` variable.
4. Connect Supabase Auth and replace local storage with an authenticated repository/API layer. Disable public self-sign-up unless church leadership explicitly wants it; provision accounts by invitation.
5. Configure secure environment variables in Vercel for Development, Preview and Production. Use the Supabase URL and publishable/anon key in client code only after RLS is reviewed. Keep privileged keys server-only.
6. Finish service-to-usher assignments, test every role with a separate account, and confirm cross-church isolation before production use.
7. Configure a public domain only if the church provides one; add redirect URLs for the selected production and preview hostnames.
8. Configure backup retention and perform a restore test before importing any live data.

## Environment variables for the future Supabase adapter

The current prototype does not read these variables yet. They are listed for the planned auth/data integration:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
```

Server-side administrative operations, if later required, must use a separate **non-public** environment variable and must never be bundled into client components.

## Build verification

```bash
npm run typecheck
npm run build
```

Vercel should build the current demo without credentials. The product should not be considered production-ready until authentication, database integration, role/RLS tests, restore validation, privacy sign-off and a church pilot have been completed.
