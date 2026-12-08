-- Add default service templates and a least-privilege lookup for assigning ushers.
create or replace function ihtcms.seed_default_services()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, ihtcms
as $$
begin
  insert into ihtcms.services (church_id, title, service_type, start_time, venue)
  values
    (new.id, 'Sunday Worship Service', 'Sunday Service', '09:00', 'Main Sanctuary'),
    (new.id, 'Midweek Service', 'Midweek Service', '18:00', 'Main Sanctuary'),
    (new.id, 'Prayer Meeting', 'Prayer Meeting', '18:00', 'Main Sanctuary'),
    (new.id, 'Special Programme', 'Special Programme', null, 'Main Sanctuary');
  return new;
end;
$$;

create trigger churches_seed_default_services after insert on ihtcms.churches
  for each row execute function ihtcms.seed_default_services();

create or replace function ihtcms.church_usher_lookup(_church_id uuid)
returns table (user_id uuid, full_name text)
language sql
stable
security definer
set search_path = pg_catalog, ihtcms
as $$
  select ucr.user_id, coalesce(nullif(trim(p.full_name), ''), p.email, 'Usher')
  from ihtcms.user_church_roles as ucr
  join ihtcms.profiles as p on p.id = ucr.user_id
  where ucr.church_id = _church_id
    and ucr.role = 'usher'
    and ucr.is_active
    and ihtcms.has_church_role(_church_id, array['super_admin','admin'])
  order by p.full_name;
$$;

revoke execute on function ihtcms.seed_default_services() from public, anon, authenticated;
revoke execute on function ihtcms.church_usher_lookup(uuid) from public, anon;
grant execute on function ihtcms.church_usher_lookup(uuid) to authenticated;
