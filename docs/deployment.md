# Deployment & production readiness

## Current deployment

- **Vercel:** project `ihtcms`, production alias `https://ihtcms.vercel.app`. Its existing Vercel SSO protection is intentionally unchanged.
- **Supabase:** the user-selected existing ShopFloorPOS project. IHTCMS uses a separate `ihtcms` schema; the migrations do not alter existing `public` tables or Supabase Auth settings.
- **Database:** six IHTCMS migrations are applied. They create 22 tables, 54 row-level security policies, audit/authorization functions, the requested member statuses, default finance categories and service templates, tenant-scoped sign-in/password audit logging, role-checked user-administration RPCs and scoped access restoration. The `authenticator` role's `pgrst.db_schemas` setting includes `public,graphql_public,ihtcms`.
- **User management:** JWT-verified Supabase Edge Function `ihtcms-user-admin` is active. It verifies active church roles, restricts account administration to a church Super Admin, uses its server-side service key only for Auth Admin operations, retains shared Auth identities when IHTCMS access is removed, and prevents removal of the last active Super Admin. IHTCMS table reads and changes use the caller's JWT through tenant-checked `ihtcms` RPCs; `service_role` has no schema/table grants and does not need them.
- **Auth:** public sign-up remains disabled and the existing shared Auth site URL/redirect configuration is unchanged. The initial church and confirmed Super Admin are provisioned in the live database; identifiers are intentionally omitted from source control. No member, visitor, attendance or financial records have been imported. The user confirmed the live workspace opens and works; role-by-role security verification remains recommended.
- **Vercel environment:** only the Supabase URL and browser-safe publishable key are configured in Vercel **Production**. No service-role/secret key is in Vercel, source control or browser code; the server-side Edge Function relies on Supabase's protected function secrets.

The selected Supabase project is shared with ShopFloorPOS and other applications. The isolated schema reduces table/policy collisions, but Auth, database compute, backups and project-level settings remain shared. Do not change global Auth or API settings without considering those applications.

## First-time church setup

The live In His Time Ministry workspace and its first Super Admin are already provisioned. The SQL bootstrap and role-provisioning examples below are retained only for a separately reviewed fresh deployment; do not rerun them against the existing church.

For the current workspace:

1. Sign in at the SSO-protected Vercel URL with the assigned Supabase Auth identity. Public self-sign-up stays disabled.
2. In **Settings → Church user access**, add a person with their intended church role. A new identity receives a strong temporary password shown once for secure handoff. No invitation email is sent. If the identity already exists in the shared Supabase Auth project, IHTCMS links it without changing that identity's password or other-app access.
3. New IHTCMS-created identities must change the temporary password at first sign-in. Any signed-in user can later change it from the key icon in the top bar. Password changes update the shared Supabase Auth identity; only IHTCMS access/session state is church-scoped.
4. To remove a person, use **Remove** in Church user access. This sets that church's role assignments inactive; it does not delete the global Auth identity or revoke that identity from other applications. The final active Super Admin cannot be removed. A periodic/focus check clears removed users from this IHTCMS browser session.
5. In **Attendance → Service team assignments**, assign active Usher-role accounts to the service templates they serve. Usher check-ins are restricted to assigned services by RLS.
6. Test each role using separate accounts, including cross-church isolation, visitor conversion, pastoral-note privacy, finance privacy and unauthorized writes before importing records.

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

Both are public browser configuration. A Supabase **service-role/secret key must never** be put in `NEXT_PUBLIC_` variables, browser code, source control or a Vercel deployment. The JWT-verified `ihtcms-user-admin` Edge Function uses the existing protected Supabase function secrets only for Auth Admin operations; its service key is not sent to the browser and is not granted access to the IHTCMS schema. Authenticated database reads/writes use the user's JWT, RLS for membership checks, and narrowly scoped SECURITY DEFINER RPCs for audited user changes. Supabase RLS remains the authorization boundary; the in-app role selector is only a preview among roles already assigned to that Auth user.

The shared project's Supabase Auth configuration has public sign-up disabled and an existing site URL belonging to another application. IHTCMS uses password sign-in, so that global configuration was preserved. New IHTCMS accounts are created by the server function with a one-time temporary password; IHTCMS does not send invite emails. Signed-in users can change passwords, including the forced first-login change for new IHTCMS identities. Because the Supabase Auth project is shared, password changes update that shared identity. Locked-out users still need project-admin-assisted recovery.

## Migrations and verification

Applied migrations are tracked in Supabase history and their local filenames use the recorded versions:

- `supabase/migrations/20261208022206_initial_church_management.sql`
- `supabase/migrations/20261208022216_add_requested_member_statuses.sql`
- `supabase/migrations/20261208022641_add_attendance_service_setup.sql`
- `supabase/migrations/20261208085440_add_security_event_logging.sql`
- `supabase/migrations/20261208085941_add_user_management_rpcs.sql`
- `supabase/migrations/20261208090207_scope_church_user_restore.sql`

The `ihtcms-user-admin` Edge Function is deployed with JWT verification enabled; it uses server-side Auth Admin operations and tenant-scoped role checks. I verified the live database ACLs: `authenticated` has the required IHTCMS schema/table access and RPC execution; `service_role` has no IHTCMS schema/table access, as intended. A read-only simulated-JWT check returned the active Super Admin role and successfully listed the church user count through the deployed SECURITY DEFINER RPC. This validates the database authorization path, not a full browser-to-Edge-Function request. The live IHTCMS workspace was previously confirmed by the user to open and work. Manual end-to-end testing with newly provisioned accounts and role-specific browser checks remains recommended. The audit ledger contains existing sensitive-record triggers plus signed-in, password-change and Super Admin user-access events; event metadata excludes passwords, tokens and full private-row snapshots. The database remains without imported member, visitor, attendance or financial records. `npm run typecheck`, `npm run build`, a separate TypeScript check of the Deno function source and `git diff --check` are the local application checks.

## Backups, privacy and rollout

- Take a database backup and test a restore before importing live records.
- Import only approved member/visitor data and avoid migrating sensitive pastoral notes unless the church has approved a retention and access policy.
- Confirm consent for visitor contact fields and media links.
- Finance is a basic ledger, not double-entry accounting; continue formal finance review outside IHTCMS.
- Vercel SSO remains enabled. Do not remove the protection or change domains without authorization.
- Schedule a small church pilot, role-specific training and a post-launch access review before routine use.
