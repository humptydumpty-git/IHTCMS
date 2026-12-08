-- Reporting support, physical inventory, explicit account identity fields,
-- and database-captured member status history.
begin;

alter table ihtcms.attendance_sessions
  add column if not exists responsible_person text
    check (responsible_person is null or length(trim(responsible_person)) <= 120);

alter table ihtcms.profiles
  add column if not exists username text,
  add column if not exists first_name text not null default '',
  add column if not exists last_name text not null default '';

alter table ihtcms.profiles
  add constraint profiles_first_name_length check (length(first_name) <= 80),
  add constraint profiles_last_name_length check (length(last_name) <= 80),
  add constraint profiles_username_format check (
    username is null or username ~ '^[A-Za-z0-9][A-Za-z0-9._-]{2,29}$'
  );
create unique index profiles_username_ci_unique
  on ihtcms.profiles (lower(username))
  where username is not null;

create table ihtcms.inventory_items (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references ihtcms.churches(id) on delete cascade,
  item_name text not null check (length(trim(item_name)) between 1 and 160),
  category text not null default 'Other' check (length(trim(category)) between 1 and 80),
  description text,
  quantity integer not null default 1 check (quantity >= 0),
  item_condition text not null default 'good'
    check (item_condition in ('excellent', 'good', 'fair', 'needs_repair')),
  item_status text not null default 'available'
    check (item_status in ('available', 'maintenance', 'missing', 'disposed')),
  location text,
  serial_number text,
  purchase_date date,
  estimated_unit_value numeric(14, 2) check (estimated_unit_value is null or estimated_unit_value >= 0),
  notes text,
  created_by uuid references ihtcms.profiles(id) on delete set null,
  updated_by uuid references ihtcms.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id)
);
create index inventory_items_church_category_name_idx
  on ihtcms.inventory_items (church_id, category, item_name);
create index inventory_items_church_status_idx
  on ihtcms.inventory_items (church_id, item_status, item_condition);

create trigger inventory_items_set_updated_at before update on ihtcms.inventory_items
  for each row execute function ihtcms.set_updated_at();
create trigger inventory_items_audit after insert or update or delete on ihtcms.inventory_items
  for each row execute function ihtcms.audit_sensitive_change();

alter table ihtcms.inventory_items enable row level security;
create policy inventory_items_read on ihtcms.inventory_items
  for select to authenticated
  using (ihtcms.has_church_role(church_id, array['super_admin','admin','pastor','treasurer']));
create policy inventory_items_manage on ihtcms.inventory_items
  for all to authenticated
  using (ihtcms.has_church_role(church_id, array['super_admin','admin','treasurer']))
  with check (ihtcms.has_church_role(church_id, array['super_admin','admin','treasurer']));
grant select, insert, update, delete on ihtcms.inventory_items to authenticated;

-- A baseline snapshot records when accurate status tracking begins. It is not
-- presented as a historical departure/join event because old transition dates
-- cannot be reconstructed from the current member row alone.
create table ihtcms.member_status_history (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references ihtcms.churches(id) on delete cascade,
  member_id uuid not null,
  previous_status ihtcms.member_status,
  new_status ihtcms.member_status not null,
  changed_by uuid references ihtcms.profiles(id) on delete set null,
  changed_at timestamptz not null default now(),
  is_baseline boolean not null default false,
  unique (church_id, id),
  foreign key (church_id, member_id) references ihtcms.members(church_id, id) on delete cascade
);
create index member_status_history_church_time_idx
  on ihtcms.member_status_history (church_id, changed_at desc);
create index member_status_history_member_time_idx
  on ihtcms.member_status_history (church_id, member_id, changed_at desc);

insert into ihtcms.member_status_history (
  church_id, member_id, previous_status, new_status, changed_by, changed_at, is_baseline
)
select m.church_id, m.id, null, m.status, m.updated_by, now(), true
from ihtcms.members as m;

create or replace function ihtcms.record_member_status_history()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, ihtcms
as $$
begin
  if tg_op = 'INSERT' then
    insert into ihtcms.member_status_history (
      church_id, member_id, previous_status, new_status, changed_by, changed_at, is_baseline
    ) values (
      new.church_id, new.id, null, new.status,
      coalesce(auth.uid(), new.created_by), coalesce(new.created_at, now()), false
    );
  elsif old.status is distinct from new.status then
    insert into ihtcms.member_status_history (
      church_id, member_id, previous_status, new_status, changed_by, changed_at, is_baseline
    ) values (
      new.church_id, new.id, old.status, new.status,
      coalesce(auth.uid(), new.updated_by), now(), false
    );
  end if;
  return new;
end;
$$;
create trigger members_record_status_history
  after insert or update of status on ihtcms.members
  for each row execute function ihtcms.record_member_status_history();

alter table ihtcms.member_status_history enable row level security;
create policy member_status_history_read on ihtcms.member_status_history
  for select to authenticated
  using (ihtcms.has_church_role(church_id, array['super_admin','admin','pastor']));
grant select on ihtcms.member_status_history to authenticated;
revoke insert, update, delete on ihtcms.member_status_history from public, anon, authenticated, service_role;
revoke all on function ihtcms.record_member_status_history() from public, anon, authenticated, service_role;

-- Inventory changes are auditable without exposing the wider audit ledger to
-- roles that should not see it.
drop policy if exists audit_logs_read on ihtcms.audit_logs;
create policy audit_logs_read on ihtcms.audit_logs for select to authenticated using (
  ihtcms.has_church_role(church_id, array['super_admin'])
  or (entity_type = 'financial_transactions' and ihtcms.has_church_role(church_id, array['treasurer']))
  or (entity_type = 'members' and ihtcms.has_church_role(church_id, array['admin','pastor']))
  or (entity_type = 'pastoral_notes' and ihtcms.has_church_role(church_id, array['pastor']))
  or (entity_type in ('attendance_sessions','attendance_records','programme_items','sermons','visitors','announcements')
      and ihtcms.has_church_role(church_id, array['admin','pastor']))
  or (entity_type = 'inventory_items' and ihtcms.has_church_role(church_id, array['admin','pastor','treasurer']))
);

-- Keep the user directory response limited to names, usernames, roles and
-- statuses. Email remains available only in the Admin/Super Admin management
-- screen; other report lookups return no contact details.
drop function ihtcms.list_church_users(uuid);
create function ihtcms.list_church_users(_church_id uuid)
returns table (
  user_id uuid,
  email text,
  username text,
  first_name text,
  last_name text,
  role ihtcms.church_role,
  is_active boolean
)
language plpgsql
stable
security definer
set search_path = pg_catalog, ihtcms
as $$
begin
  if auth.uid() is null or not ihtcms.has_church_role(_church_id, array['super_admin','admin']) then
    raise exception using errcode = '42501', message = 'Active Admin or Super Admin access required';
  end if;

  return query
  select ucr.user_id, p.email, p.username, p.first_name, p.last_name, ucr.role, ucr.is_active
  from ihtcms.user_church_roles as ucr
  left join ihtcms.profiles as p on p.id = ucr.user_id
  where ucr.church_id = _church_id
  order by coalesce(nullif(p.last_name, ''), ''), coalesce(nullif(p.first_name, ''), ''), p.username, p.email, ucr.role;
end;
$$;
revoke all on function ihtcms.list_church_users(uuid) from public, anon;
grant execute on function ihtcms.list_church_users(uuid) to authenticated;

-- The profile names provided during IHTCMS provisioning are saved in the
-- isolated IHTCMS profile row. Existing shared Auth accounts are not renamed.
drop function ihtcms.provision_church_user(uuid, uuid, text, text, ihtcms.church_role, boolean);
create function ihtcms.provision_church_user(
  _church_id uuid,
  _user_id uuid,
  _email text,
  _username text,
  _first_name text,
  _last_name text,
  _role ihtcms.church_role,
  _new_auth_account boolean
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, ihtcms
as $$
declare
  actor_role_value ihtcms.church_role;
  action_label text;
  event_summary text;
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'Active Admin or Super Admin access required';
  end if;
  if ihtcms.has_church_role(_church_id, array['super_admin']) then
    actor_role_value := 'super_admin';
  elsif ihtcms.has_church_role(_church_id, array['admin']) then
    actor_role_value := 'admin';
  else
    raise exception using errcode = '42501', message = 'Active Admin or Super Admin access required';
  end if;
  if _role = 'super_admin' and actor_role_value <> 'super_admin' then
    raise exception using errcode = '42501', message = 'Only a Super Admin may grant Super Admin access';
  end if;

  if _user_id is null
     or _role is null
     or _username is null
     or _username !~ '^[A-Za-z0-9][A-Za-z0-9._-]{2,29}$'
     or length(trim(coalesce(_first_name, ''))) not between 1 and 80
     or length(trim(coalesce(_last_name, ''))) not between 1 and 80 then
    raise exception using errcode = '22023', message = 'A username, first name and last name are required';
  end if;
  if not exists (select 1 from auth.users as u where u.id = _user_id) then
    raise exception using errcode = '23503', message = 'The Supabase Auth identity does not exist';
  end if;
  if not exists (select 1 from ihtcms.churches where id = _church_id) then
    raise exception using errcode = '23503', message = 'The IHTCMS church does not exist';
  end if;

  insert into ihtcms.profiles (id, email, username, first_name, last_name)
  values (
    _user_id,
    nullif(lower(trim(coalesce(_email, ''))), ''),
    trim(_username), trim(_first_name), trim(_last_name)
  )
  on conflict (id) do update set
    email = coalesce(excluded.email, ihtcms.profiles.email),
    username = excluded.username,
    first_name = excluded.first_name,
    last_name = excluded.last_name;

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
    actor_role_value,
    action_label,
    'church_user',
    _user_id,
    event_summary,
    jsonb_build_object('role', _role, 'auth_account_created', _new_auth_account, 'username', trim(_username))
  );
end;
$$;
revoke all on function ihtcms.provision_church_user(uuid, uuid, text, text, text, text, ihtcms.church_role, boolean) from public, anon;
grant execute on function ihtcms.provision_church_user(uuid, uuid, text, text, text, text, ihtcms.church_role, boolean) to authenticated;

drop function ihtcms.church_usher_lookup(uuid);
create function ihtcms.church_usher_lookup(_church_id uuid)
returns table (user_id uuid, first_name text, username text)
language sql
stable
security definer
set search_path = pg_catalog, ihtcms
as $$
  select ucr.user_id, p.first_name, p.username
  from ihtcms.user_church_roles as ucr
  left join ihtcms.profiles as p on p.id = ucr.user_id
  where ucr.church_id = _church_id
    and ucr.role = 'usher'
    and ucr.is_active
    and ihtcms.has_church_role(_church_id, array['super_admin','admin'])
  order by coalesce(nullif(p.first_name, ''), ''), p.username;
$$;
revoke all on function ihtcms.church_usher_lookup(uuid) from public, anon;
grant execute on function ihtcms.church_usher_lookup(uuid) to authenticated;

create function ihtcms.church_staff_lookup(_church_id uuid)
returns table (user_id uuid, first_name text, last_name text, username text, roles text[])
language sql
stable
security definer
set search_path = pg_catalog, ihtcms
as $$
  select ucr.user_id, p.first_name, p.last_name, p.username,
    array_agg(distinct ucr.role::text order by ucr.role::text) as roles
  from ihtcms.user_church_roles as ucr
  left join ihtcms.profiles as p on p.id = ucr.user_id
  where ucr.church_id = _church_id
    and ucr.is_active
    and ihtcms.has_church_role(_church_id, array['super_admin','admin','pastor'])
  group by ucr.user_id, p.first_name, p.last_name, p.username
  order by coalesce(nullif(p.last_name, ''), ''), coalesce(nullif(p.first_name, ''), ''), p.username;
$$;
revoke all on function ihtcms.church_staff_lookup(uuid) from public, anon;
grant execute on function ihtcms.church_staff_lookup(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
