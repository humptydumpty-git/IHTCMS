-- Tenant-scoped, authenticated RPCs for IHTCMS user administration.
-- Auth Admin actions remain in the Edge Function; this function layer keeps
-- service_role away from the shared IHTCMS data tables.
create or replace function ihtcms.list_church_users(_church_id uuid)
returns table (
  user_id uuid,
  email text,
  full_name text,
  role ihtcms.church_role,
  is_active boolean
)
language plpgsql
stable
security definer
set search_path = pg_catalog, ihtcms
as $$
begin
  if auth.uid() is null or not ihtcms.has_church_role(_church_id, array['super_admin']) then
    raise exception using errcode = '42501', message = 'Active Super Admin access required';
  end if;

  return query
  select ucr.user_id, p.email, p.full_name, ucr.role, ucr.is_active
  from ihtcms.user_church_roles as ucr
  left join ihtcms.profiles as p on p.id = ucr.user_id
  where ucr.church_id = _church_id
  order by coalesce(p.full_name, ''), p.email, ucr.role;
end;
$$;

create or replace function ihtcms.provision_church_user(
  _church_id uuid,
  _user_id uuid,
  _email text,
  _full_name text,
  _role ihtcms.church_role,
  _new_auth_account boolean
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, ihtcms
as $$
declare
  action_label text;
  event_summary text;
begin
  if auth.uid() is null or not ihtcms.has_church_role(_church_id, array['super_admin']) then
    raise exception using errcode = '42501', message = 'Active Super Admin access required';
  end if;
  if _user_id is null or _role is null or length(trim(coalesce(_full_name, ''))) not between 1 and 120 then
    raise exception using errcode = '22023', message = 'Valid user details are required';
  end if;
  if not exists (select 1 from auth.users as u where u.id = _user_id) then
    raise exception using errcode = '23503', message = 'The Supabase Auth identity does not exist';
  end if;
  if not exists (select 1 from ihtcms.churches where id = _church_id) then
    raise exception using errcode = '23503', message = 'The IHTCMS church does not exist';
  end if;

  insert into ihtcms.profiles (id, email, full_name)
  values (_user_id, nullif(lower(trim(coalesce(_email, ''))), ''), trim(_full_name))
  on conflict (id) do nothing;

  insert into ihtcms.user_church_roles (church_id, user_id, role, is_active)
  values (_church_id, _user_id, _role, true)
  on conflict (church_id, user_id, role) do update set is_active = true;

  action_label := case when _new_auth_account then 'created' else 'added' end;
  event_summary := case when _new_auth_account then 'Created IHTCMS user account' else 'Added an existing Supabase identity to IHTCMS' end;
  insert into ihtcms.audit_logs (
    church_id, actor_user_id, actor_role, action, entity_type, entity_id, summary, metadata
  ) values (
    _church_id,
    auth.uid(),
    'super_admin',
    action_label,
    'church_user',
    _user_id,
    event_summary,
    jsonb_build_object('role', _role, 'auth_account_created', _new_auth_account)
  );
end;
$$;

create or replace function ihtcms.deactivate_church_user(_church_id uuid, _user_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, ihtcms
as $$
declare
  affected_roles text[];
  active_admin_count integer;
begin
  if _church_id is null then
    raise exception using errcode = '22023', message = 'A church workspace is required';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(_church_id::text, 0));
  if auth.uid() is null or not ihtcms.has_church_role(_church_id, array['super_admin']) then
    raise exception using errcode = '42501', message = 'Active Super Admin access required';
  end if;
  if _user_id is null or _user_id = auth.uid() then
    raise exception using errcode = '42501', message = 'You cannot remove your own IHTCMS access';
  end if;

  select array_agg(ucr.role::text order by ucr.role::text)
    into affected_roles
  from ihtcms.user_church_roles as ucr
  where ucr.church_id = _church_id and ucr.user_id = _user_id and ucr.is_active;
  if affected_roles is null then
    raise exception using errcode = 'P0002', message = 'This user has no active IHTCMS access';
  end if;

  if 'super_admin' = any(affected_roles) then
    select count(*)::integer into active_admin_count
    from ihtcms.user_church_roles as ucr
    where ucr.church_id = _church_id and ucr.role = 'super_admin' and ucr.is_active;
    if active_admin_count <= 1 then
      raise exception using errcode = '23514', message = 'The last active Super Admin cannot be removed';
    end if;
  end if;

  update ihtcms.user_church_roles
  set is_active = false
  where church_id = _church_id and user_id = _user_id and is_active;

  insert into ihtcms.audit_logs (
    church_id, actor_user_id, actor_role, action, entity_type, entity_id, summary, metadata
  ) values (
    _church_id, auth.uid(), 'super_admin', 'deactivated', 'church_user', _user_id,
    'Removed user access from the church workspace',
    jsonb_build_object('roles', to_jsonb(affected_roles))
  );
end;
$$;

create or replace function ihtcms.reactivate_church_user(_church_id uuid, _user_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, ihtcms
as $$
declare
  restored_roles text[];
begin
  if _church_id is null then
    raise exception using errcode = '22023', message = 'A church workspace is required';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(_church_id::text, 0));
  if auth.uid() is null or not ihtcms.has_church_role(_church_id, array['super_admin']) then
    raise exception using errcode = '42501', message = 'Active Super Admin access required';
  end if;
  if _user_id is null then
    raise exception using errcode = '22023', message = 'A church user is required';
  end if;

  select array_agg(ucr.role::text order by ucr.role::text)
    into restored_roles
  from ihtcms.user_church_roles as ucr
  where ucr.church_id = _church_id and ucr.user_id = _user_id;
  if restored_roles is null then
    raise exception using errcode = 'P0002', message = 'This user has no IHTCMS role in this church';
  end if;

  update ihtcms.user_church_roles
  set is_active = true
  where church_id = _church_id and user_id = _user_id;

  insert into ihtcms.audit_logs (
    church_id, actor_user_id, actor_role, action, entity_type, entity_id, summary, metadata
  ) values (
    _church_id, auth.uid(), 'super_admin', 'reactivated', 'church_user', _user_id,
    'Restored user access to the church workspace',
    jsonb_build_object('roles', to_jsonb(restored_roles))
  );
end;
$$;

revoke all on function ihtcms.list_church_users(uuid) from public, anon;
revoke all on function ihtcms.provision_church_user(uuid, uuid, text, text, ihtcms.church_role, boolean) from public, anon;
revoke all on function ihtcms.deactivate_church_user(uuid, uuid) from public, anon;
revoke all on function ihtcms.reactivate_church_user(uuid, uuid) from public, anon;
grant execute on function ihtcms.list_church_users(uuid) to authenticated;
grant execute on function ihtcms.provision_church_user(uuid, uuid, text, text, ihtcms.church_role, boolean) to authenticated;
grant execute on function ihtcms.deactivate_church_user(uuid, uuid) to authenticated;
grant execute on function ihtcms.reactivate_church_user(uuid, uuid) to authenticated;
