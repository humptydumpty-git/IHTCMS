-- A restore reactivates only the roles captured by the corresponding removal,
-- never older roles that were already inactive before that removal.
create or replace function ihtcms.reactivate_church_user(_church_id uuid, _user_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, ihtcms
as $$
declare
  restored_roles text[];
  restored_count integer;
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

  select array_agg(role_name)
    into restored_roles
  from (
    select jsonb_array_elements_text(al.metadata -> 'roles') as role_name
    from ihtcms.audit_logs as al
    where al.church_id = _church_id
      and al.entity_type = 'church_user'
      and al.entity_id = _user_id
      and al.action = 'deactivated'
    order by al.occurred_at desc, al.id desc
    limit 1
  ) as removal_snapshot;
  if coalesce(cardinality(restored_roles), 0) = 0 then
    raise exception using errcode = 'P0002', message = 'No recorded church access removal is available to restore';
  end if;

  update ihtcms.user_church_roles
  set is_active = true
  where church_id = _church_id
    and user_id = _user_id
    and role::text = any(restored_roles)
    and not is_active;
  get diagnostics restored_count = row_count;
  if restored_count = 0 then
    raise exception using errcode = 'P0002', message = 'There are no removed church roles to restore';
  end if;

  insert into ihtcms.audit_logs (
    church_id, actor_user_id, actor_role, action, entity_type, entity_id, summary, metadata
  ) values (
    _church_id, auth.uid(), 'super_admin', 'reactivated', 'church_user', _user_id,
    'Restored user access to the church workspace',
    jsonb_build_object('roles', to_jsonb(restored_roles))
  );
end;
$$;
