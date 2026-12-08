# Deployment & production readiness

## Current deployment

- **Vercel:** project `ihtcms`, production alias `https://ihtcms.vercel.app`. Its existing Vercel SSO protection is intentionally unchanged.
- **Supabase:** the user-selected existing ShopFloorPOS project. IHTCMS uses a separate `ihtcms` schema; the migrations do not alter existing `public` tables or Supabase Auth settings.
- **Database:** three IHTCMS migrations are applied. They create 22 tables, 54 row-level security policies, audit/authorization functions, the requested member statuses, default finance categories, and default service templates. The `authenticator` role's `pgrst.db_schemas` setting now includes `public,graphql_public,ihtcms`.
- **API exposure check:** Supabase reports the REST service healthy, but its health metadata still lists `public,graphql_public`. Treat effective `ihtcms` REST exposure as unverified until an authenticated browser/API test succeeds; do not onboard users or import data before confirming it.
- **Auth:** public sign-up remains disabled and the existing shared Auth site URL/redirect configuration is unchanged. The initial church and confirmed Super Admin are provisioned in the live database; tenant/account identifiers are intentionally not recorded here. No member, visitor, attendance or financial records have been imported.
- **Vercel environment:** the Supabase URL and browser-safe publishable key are configured for **Production only**. No service-role/secret key is in Vercel or the browser bundle.

The selected Supabase project is shared with ShopFloorPOS and other applications. The isolated schema reduces table/policy collisions, but Auth, database compute, backups and project-level settings remain shared. Do not change global Auth or API settings without considering those applications.

## First-time church setup

The production app is invitation-only. A church must be provisioned and the first Super Admin must already exist in Supabase Auth before anyone can enter the workspace.

1. In Supabase **Authentication → Users**, confirm the intended administrator already has an Auth account. If not, create/invite that user in the dashboard; do not enable public sign-up for the shared project.
2. Replace the three example values in the SQL below with the confirmed church name, location and exact Auth email, then run it once in the Supabase SQL editor. It refuses to run if an IHTCMS church already exists. The church-insert triggers automatically add starter finance categories and service templates.
3. Sign in at the Vercel URL. On the first sign-in, IHTCMS creates the user's own profile row; the initial administrator's profile and `super_admin` role are created by the bootstrap SQL.
4. Create additional Auth users in the Supabase dashboard, then run the reviewed role-provisioning example below for each user. The current UI does not invite users or grant church roles.
5. In **Attendance → Service team assignments**, assign active Usher-role accounts to the service templates they serve. Usher check-ins are restricted to assigned services by RLS.
6. Test each role using a separate account, including cross-church isolation, visitor conversion, pastoral-note privacy, finance privacy and unauthorized writes, before importing real data.

```sql
do $ihtcms_bootstrap$
declare
  admin_email text := lower('REPLACE_WITH_EXISTING_AUTH_EMAIL');
  church_name text := 'REPLACE_WITH_CHURCH_NAME';
  church_location text := 'REPLACE_WITH_LOCATION';
  bootstrap_user_id uuid;
  bootstrap_church_id uuid;
begin
  if exists (select 1 from ihtcms.churches) then
    raise exception 'IHTCMS already has a church; do not rerun the first-workspace bootstrap.';
  end if;

  select u.id into bootstrap_user_id
  from auth.users as u
  where lower(u.email) = admin_email;

  if bootstrap_user_id is null then
    raise exception 'The selected email does not exist in Supabase Auth. Create/invite the account first.';
  end if;

  insert into ihtcms.churches (name, location)
  values (church_name, nullif(church_location, ''))
  returning id into bootstrap_church_id;

  insert into ihtcms.profiles (id, email, full_name)
  select u.id, u.email,
         coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), split_part(u.email, '@', 1))
  from auth.users as u
  where u.id = bootstrap_user_id
  on conflict (id) do update set email = excluded.email;

  insert into ihtcms.user_church_roles (church_id, user_id, role)
  values (bootstrap_church_id, bootstrap_user_id, 'super_admin')
  on conflict (church_id, user_id, role) do nothing;
end
$ihtcms_bootstrap$;
```

### Provision an additional staff role

First create or invite the person in Supabase Auth. Find the church UUID with `select id, name from ihtcms.churches;`, then run the example in the Supabase SQL editor. Replace the email and UUID placeholders; it refuses unknown Auth accounts, a missing church, a missing active Super Admin, and accidental Super Admin grants. Repeat once per role assignment. Only a trusted project administrator should execute it.

```sql
do $ihtcms_provision$
declare
  super_admin_email text := lower('REPLACE_WITH_EXISTING_SUPER_ADMIN_AUTH_EMAIL');
  staff_email text := lower('REPLACE_WITH_EXISTING_STAFF_AUTH_EMAIL');
  target_church_id uuid := 'REPLACE_WITH_IHTCMS_CHURCH_UUID';
  target_role ihtcms.church_role := 'usher';
  super_admin_id uuid;
  staff_user_id uuid;
  staff_email_actual text;
  staff_full_name text;
begin
  if target_role = 'super_admin' then
    raise exception 'This routine does not grant Super Admin; use a separately reviewed process.';
  end if;

  select u.id into super_admin_id
  from auth.users as u
  where lower(u.email) = super_admin_email;
  if super_admin_id is null or not exists (
    select 1 from ihtcms.user_church_roles as ucr
    where ucr.church_id = target_church_id
      and ucr.user_id = super_admin_id
      and ucr.role = 'super_admin'
      and ucr.is_active
  ) then
    raise exception 'The specified account is not an active Super Admin of this church.';
  end if;

  if not exists (select 1 from ihtcms.churches where id = target_church_id) then
    raise exception 'The specified IHTCMS church does not exist.';
  end if;

  select u.id, u.email,
         coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), split_part(u.email, '@', 1))
    into staff_user_id, staff_email_actual, staff_full_name
  from auth.users as u
  where lower(u.email) = staff_email;
  if staff_user_id is null then
    raise exception 'The specified staff email does not exist in Supabase Auth. Create/invite the account first.';
  end if;

  insert into ihtcms.profiles (id, email, full_name)
  values (staff_user_id, staff_email_actual, staff_full_name)
  on conflict (id) do update set email = excluded.email;

  insert into ihtcms.user_church_roles (church_id, user_id, role, is_active)
  values (target_church_id, staff_user_id, target_role, true)
  on conflict (church_id, user_id, role) do update set is_active = true;
end
$ihtcms_provision$;
```

## Environment and security

Production requires:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
```

Both are public browser configuration. A Supabase **service-role/secret key must never** be put in `NEXT_PUBLIC_` variables, browser code, source control or a client-facing deployment. Supabase RLS is the authorization boundary; the in-app role selector is only a preview among roles already assigned to that Auth user.

The shared project's Supabase Auth configuration currently has public sign-up disabled and an existing site URL belonging to another application. IHTCMS uses password sign-in, so that global configuration was preserved. Password-reset and invitation flows are not yet part of the IHTCMS UI.

## Migrations and verification

Applied migrations are tracked in Supabase history and their local filenames use the recorded versions:

- `supabase/migrations/20261208022206_initial_church_management.sql`
- `supabase/migrations/20261208022216_add_requested_member_statuses.sql`
- `supabase/migrations/20261208022641_add_attendance_service_setup.sql`

The schema was exercised in a local PGlite validation database, including RLS-protected writes, audit triggers, requested status values, default finance/service seeding and preservation of existing public tables. A read-only live PostgreSQL test using the confirmed Super Admin's authenticated role and JWT claims saw one church, one active role, four services and eight finance categories; it saw no member rows and rolled back without writes. Supabase REST health still reports only `public,graphql_public` even though the `authenticator` role setting includes `ihtcms`. Effective PostgREST access, actual browser sign-in and role-by-role browser tests remain pending; do not import real records until these checks pass. `npm run typecheck`, `npm run build` and `git diff --check` are the application checks.

## Backups, privacy and rollout

- Take a database backup and test a restore before importing live records.
- Import only approved member/visitor data and avoid migrating sensitive pastoral notes unless the church has approved a retention and access policy.
- Confirm consent for visitor contact fields and media links.
- Finance is a basic ledger, not double-entry accounting; continue formal finance review outside IHTCMS.
- Vercel SSO remains enabled. Do not remove the protection or change domains without authorization.
- Schedule a small church pilot, role-specific training and a post-launch access review before routine use.
