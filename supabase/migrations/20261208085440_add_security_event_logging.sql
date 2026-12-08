-- Add tenant-scoped sign-in and password-change events to the existing audit ledger.
-- This function records actor, role and event only; it never accepts or stores credentials.
create or replace function ihtcms.record_security_event(_church_id uuid, _event text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, ihtcms
as $$
declare
  actor_role_value ihtcms.church_role;
  event_summary text;
begin
  if _event is null or _event not in ('login', 'password_changed') then
    raise exception using errcode = '22023', message = 'Unsupported security event';
  end if;

  if auth.uid() is null or not ihtcms.has_church_access(_church_id) then
    raise exception using errcode = '42501', message = 'Active church access required';
  end if;

  select ucr.role into actor_role_value
  from ihtcms.user_church_roles as ucr
  where ucr.church_id = _church_id
    and ucr.user_id = auth.uid()
    and ucr.is_active
  order by case ucr.role
    when 'super_admin' then 1
    when 'pastor' then 2
    when 'admin' then 3
    when 'treasurer' then 4
    when 'usher' then 5
    when 'ministry_leader' then 6
    else 7
  end
  limit 1;

  event_summary := case _event
    when 'login' then 'Signed in to IHTCMS'
    else 'Changed account password'
  end;

  insert into ihtcms.audit_logs (
    church_id, actor_user_id, actor_role, action, entity_type, entity_id, summary, metadata
  ) values (
    _church_id,
    auth.uid(),
    actor_role_value,
    _event,
    'security',
    auth.uid(),
    event_summary,
    jsonb_build_object('event', _event)
  );
end;
$$;

revoke all on function ihtcms.record_security_event(uuid, text) from public, anon;
grant execute on function ihtcms.record_security_event(uuid, text) to authenticated;
