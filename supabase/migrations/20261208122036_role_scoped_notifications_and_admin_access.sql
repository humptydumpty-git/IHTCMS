-- Role-scoped user administration, opt-in web push, scheduled programme reminders
-- and a one-time login briefing. Push transport data is isolated from the
-- exposed IHTCMS schema and service_role receives no privileges on it.

create extension if not exists pg_cron;
create extension if not exists pg_net;

alter table ihtcms.announcements
  add column if not exists audience_roles ihtcms.church_role[] not null default array[
    'super_admin'::ihtcms.church_role, 'pastor'::ihtcms.church_role, 'admin'::ihtcms.church_role,
    'treasurer'::ihtcms.church_role, 'usher'::ihtcms.church_role,
    'ministry_leader'::ihtcms.church_role, 'viewer'::ihtcms.church_role
  ];
alter table ihtcms.programme_items
  add column if not exists notification_roles ihtcms.church_role[] not null default array[
    'super_admin'::ihtcms.church_role, 'pastor'::ihtcms.church_role, 'admin'::ihtcms.church_role,
    'treasurer'::ihtcms.church_role, 'usher'::ihtcms.church_role,
    'ministry_leader'::ihtcms.church_role, 'viewer'::ihtcms.church_role
  ];
alter table ihtcms.announcements
  add constraint announcements_audience_roles_nonempty check (cardinality(audience_roles) > 0);
alter table ihtcms.programme_items
  add constraint programme_notification_roles_nonempty check (cardinality(notification_roles) > 0);

-- Device endpoints and notification payloads live in a private, non-exposed
-- schema. IHTCMS callers can touch them only through authenticated RPCs or
-- narrow, secret-gated push-worker functions.
create schema if not exists push;
revoke all on schema push from public, anon, authenticated, service_role;

create table push.subscriptions (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references ihtcms.churches(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null check (length(endpoint) <= 2048 and endpoint ~ '^https://'),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{40,120}$'),
  auth_secret text not null check (auth_secret ~ '^[A-Za-z0-9_-]{16,100}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, user_id, endpoint),
  unique (church_id, id)
);
create index push_subscriptions_recipient_idx on push.subscriptions (church_id, user_id);

create table push.notification_jobs (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references ihtcms.churches(id) on delete cascade,
  recipient_user_id uuid not null references auth.users(id) on delete cascade,
  entity_type text not null check (entity_type in ('announcement', 'programme_item')),
  entity_id uuid not null,
  notification_kind text not null check (notification_kind in ('published', 'programme_24h', 'programme_1h')),
  scheduled_at timestamptz not null,
  title text not null check (length(title) between 1 and 120),
  body text not null check (length(body) <= 400),
  target_url text not null default '/',
  status text not null default 'pending' check (status in ('pending', 'complete', 'cancelled')),
  created_at timestamptz not null default now(),
  unique (church_id, entity_type, entity_id, notification_kind, recipient_user_id, scheduled_at),
  unique (church_id, id)
);
create index push_jobs_due_idx on push.notification_jobs (scheduled_at, id) where status = 'pending';
create index push_jobs_entity_idx on push.notification_jobs (church_id, entity_type, entity_id, status);

create table push.notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null,
  job_id uuid not null,
  subscription_id uuid not null,
  status text not null default 'pending' check (status in ('pending', 'processing', 'sent', 'failed')),
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  lease_until timestamptz,
  last_http_status integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (job_id, subscription_id),
  foreign key (church_id, job_id) references push.notification_jobs(church_id, id) on delete cascade,
  foreign key (church_id, subscription_id) references push.subscriptions(church_id, id) on delete cascade
);
create index push_deliveries_due_idx on push.notification_deliveries (next_attempt_at, lease_until, id) where status in ('pending', 'processing');

revoke all on all tables in schema push from public, anon, authenticated, service_role;
revoke all on all sequences in schema push from public, anon, authenticated, service_role;

create table ihtcms.user_briefing_state (
  church_id uuid not null references ihtcms.churches(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  last_seen_at timestamptz not null,
  primary key (church_id, user_id)
);
alter table ihtcms.user_briefing_state enable row level security;
revoke all on ihtcms.user_briefing_state from public, anon, authenticated, service_role;

-- Targeted announcement audiences apply to published noticeboard rows as well
-- as push routing. Editors retain access to drafts and all audiences.
drop policy if exists announcements_read on ihtcms.announcements;
create policy announcements_read on ihtcms.announcements for select to authenticated using (
  ihtcms.has_church_role(church_id, array['super_admin','pastor','admin'])
  or (
    status = 'published'
    and (visible_until is null or visible_until >= current_date)
    and ihtcms.has_church_role(church_id, audience_roles::text[])
  )
);

-- The authenticated actor, not the service key, remains the authorization
-- principal for every user-management RPC. Admins may manage ordinary access;
-- only a Super Admin may grant, remove or restore Super Admin access.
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
  if auth.uid() is null or not ihtcms.has_church_role(_church_id, array['super_admin','admin']) then
    raise exception using errcode = '42501', message = 'Active Admin or Super Admin access required';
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
    _church_id, auth.uid(), actor_role_value, action_label, 'church_user', _user_id,
    event_summary, jsonb_build_object('role', _role, 'auth_account_created', _new_auth_account)
  );
end;
$$;

create or replace function ihtcms.deactivate_church_user(_church_id uuid, _user_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, ihtcms, push
as $$
declare
  affected_roles text[];
  actor_role_value ihtcms.church_role;
  active_admin_count integer;
begin
  if _church_id is null then
    raise exception using errcode = '22023', message = 'A church workspace is required';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(_church_id::text, 0));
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
  if 'super_admin' = any(affected_roles) and actor_role_value <> 'super_admin' then
    raise exception using errcode = '42501', message = 'Only a Super Admin may manage Super Admin access';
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
  delete from push.subscriptions where church_id = _church_id and user_id = _user_id;
  update push.notification_jobs
    set status = 'cancelled'
    where church_id = _church_id and recipient_user_id = _user_id and status = 'pending';

  insert into ihtcms.audit_logs (
    church_id, actor_user_id, actor_role, action, entity_type, entity_id, summary, metadata
  ) values (
    _church_id, auth.uid(), actor_role_value, 'deactivated', 'church_user', _user_id,
    'Removed user access from the church workspace', jsonb_build_object('roles', to_jsonb(affected_roles))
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
  actor_role_value ihtcms.church_role;
  restored_count integer;
begin
  if _church_id is null then
    raise exception using errcode = '22023', message = 'A church workspace is required';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(_church_id::text, 0));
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
  if 'super_admin' = any(restored_roles) and actor_role_value <> 'super_admin' then
    raise exception using errcode = '42501', message = 'Only a Super Admin may restore Super Admin access';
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
    _church_id, auth.uid(), actor_role_value, 'reactivated', 'church_user', _user_id,
    'Restored user access to the church workspace', jsonb_build_object('roles', to_jsonb(restored_roles))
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

create or replace function ihtcms.save_push_subscription(
  _church_id uuid,
  _endpoint text,
  _p256dh text,
  _auth text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, ihtcms, push
as $$
begin
  if auth.uid() is null or not ihtcms.has_church_access(_church_id) then
    raise exception using errcode = '42501', message = 'Active church access is required to enable notifications';
  end if;
  if _endpoint is null or length(_endpoint) > 2048 or _endpoint !~ '^https://'
     or _p256dh is null or _p256dh !~ '^[A-Za-z0-9_-]{40,120}$'
     or _auth is null or _auth !~ '^[A-Za-z0-9_-]{16,100}$' then
    raise exception using errcode = '22023', message = 'A valid browser push subscription is required';
  end if;

  insert into push.subscriptions (church_id, user_id, endpoint, p256dh, auth_secret)
  values (_church_id, auth.uid(), _endpoint, _p256dh, _auth)
  on conflict (church_id, user_id, endpoint) do update
    set p256dh = excluded.p256dh, auth_secret = excluded.auth_secret, updated_at = now();
end;
$$;

create or replace function ihtcms.remove_push_subscription(_church_id uuid, _endpoint text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, ihtcms, push
as $$
begin
  if auth.uid() is null or not ihtcms.has_church_access(_church_id) then
    raise exception using errcode = '42501', message = 'Active church access is required to manage notifications';
  end if;
  if _endpoint is null or length(_endpoint) > 2048 then
    raise exception using errcode = '22023', message = 'A valid browser endpoint is required';
  end if;
  delete from push.subscriptions
  where church_id = _church_id and user_id = auth.uid() and endpoint = _endpoint;
end;
$$;

create or replace function ihtcms.consume_login_briefing(_church_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, ihtcms
as $$
declare
  v_user_id uuid := auth.uid();
  v_roles ihtcms.church_role[];
  v_last_seen timestamptz;
  v_timezone text;
  v_today date;
  v_announcements jsonb;
  v_programme_items jsonb;
begin
  if v_user_id is null or not ihtcms.has_church_access(_church_id) then
    raise exception using errcode = '42501', message = 'Active church access is required for the login briefing';
  end if;

  select array_agg(ucr.role order by ucr.role)
    into v_roles
  from ihtcms.user_church_roles as ucr
  where ucr.church_id = _church_id and ucr.user_id = v_user_id and ucr.is_active;
  if v_roles is null then
    raise exception using errcode = '42501', message = 'An active church role is required';
  end if;

  select case when exists (select 1 from pg_catalog.pg_timezone_names as tz where tz.name = c.timezone)
    then c.timezone else 'Africa/Accra' end
    into v_timezone
  from ihtcms.churches as c where c.id = _church_id;
  v_today := (now() at time zone coalesce(v_timezone, 'Africa/Accra'))::date;
  select s.last_seen_at into v_last_seen
  from ihtcms.user_briefing_state as s
  where s.church_id = _church_id and s.user_id = v_user_id;
  if v_last_seen is null then v_last_seen := now() - interval '7 days'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'title', a.title, 'body', a.body, 'audience', a.audience,
    'notificationRoles', a.audience_roles, 'status', a.status,
    'publishedAt', a.published_at, 'expiresAt', a.visible_until,
    'createdBy', coalesce(p.full_name, 'IHTCMS')
  ) order by a.published_at desc), '[]'::jsonb)
    into v_announcements
  from ihtcms.announcements as a
  left join ihtcms.profiles as p on p.id = a.created_by
  where a.church_id = _church_id
    and a.status = 'published'
    and a.published_at > v_last_seen
    and (a.visible_until is null or a.visible_until >= v_today)
    and a.audience_roles && v_roles;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'title', p.title, 'startDate', p.start_date, 'endDate', p.end_date,
    'startTime', p.start_time, 'venue', p.venue, 'description', coalesce(p.description, ''),
    'ministry', p.ministry_label, 'notificationRoles', p.notification_roles, 'status', p.status
  ) order by p.start_date, p.start_time nulls last), '[]'::jsonb)
    into v_programme_items
  from ihtcms.programme_items as p
  where p.church_id = _church_id
    and p.status = 'planned'
    and p.start_date between v_today and v_today + 14
    and p.notification_roles && v_roles;

  insert into ihtcms.user_briefing_state (church_id, user_id, last_seen_at)
  values (_church_id, v_user_id, now())
  on conflict (church_id, user_id) do update set last_seen_at = excluded.last_seen_at;

  return jsonb_build_object('announcements', v_announcements, 'programmeItems', v_programme_items);
end;
$$;

-- Add web-push deliveries for the active roles and currently opted-in devices.
create or replace function ihtcms.materialize_push_job_deliveries()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, ihtcms, push
as $$
begin
  if new.status <> 'pending' then return new; end if;
  insert into push.notification_deliveries (church_id, job_id, subscription_id)
  select new.church_id, new.id, s.id
  from push.subscriptions as s
  where s.church_id = new.church_id and s.user_id = new.recipient_user_id
  on conflict (job_id, subscription_id) do nothing;
  return new;
end;
$$;
create trigger push_job_materialize_deliveries
after insert on push.notification_jobs
for each row execute function ihtcms.materialize_push_job_deliveries();

create or replace function ihtcms.queue_announcement_push()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, ihtcms, push
as $$
begin
  if new.status <> 'published' then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'published' then return new; end if;

  insert into push.notification_jobs (
    church_id, recipient_user_id, entity_type, entity_id, notification_kind,
    scheduled_at, title, body, target_url
  )
  select distinct new.church_id, ucr.user_id, 'announcement', new.id, 'published',
    now(), left(new.title, 120), left(regexp_replace(coalesce(new.body, ''), '\s+', ' ', 'g'), 400), '/'
  from ihtcms.user_church_roles as ucr
  join push.subscriptions as s on s.church_id = ucr.church_id and s.user_id = ucr.user_id
  where ucr.church_id = new.church_id
    and ucr.is_active
    and ucr.role::text = any(new.audience_roles::text[])
  on conflict (church_id, entity_type, entity_id, notification_kind, recipient_user_id, scheduled_at) do nothing;
  return new;
end;
$$;
create trigger announcements_queue_push
after insert or update of status on ihtcms.announcements
for each row execute function ihtcms.queue_announcement_push();

create or replace function ihtcms.queue_programme_reminders()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, ihtcms, push
as $$
declare
  v_timezone text;
  v_event_start timestamptz;
  v_reminder record;
  v_target_user record;
  v_body text;
begin
  if tg_op = 'UPDATE' then
    update push.notification_jobs
      set status = 'cancelled'
      where church_id = new.church_id and entity_type = 'programme_item'
        and entity_id = new.id and status = 'pending';
    if new.status <> 'planned' then return new; end if;
  elsif new.status <> 'planned' then
    return new;
  end if;

  select case when exists (select 1 from pg_catalog.pg_timezone_names as tz where tz.name = c.timezone)
    then c.timezone else 'Africa/Accra' end
    into v_timezone
  from ihtcms.churches as c where c.id = new.church_id;
  v_event_start := ((new.start_date + coalesce(new.start_time, time '09:00')) at time zone coalesce(v_timezone, 'Africa/Accra'));

  for v_reminder in
    select 'programme_24h'::text as notification_kind, v_event_start - interval '24 hours' as scheduled_at
    union all
    select 'programme_1h'::text, v_event_start - interval '1 hour'
  loop
    if v_reminder.scheduled_at < now() then continue; end if;
    if v_reminder.notification_kind = 'programme_24h' then
      v_body := 'Reminder: ' || new.title || ' is tomorrow';
    else
      v_body := 'Reminder: ' || new.title || ' starts in one hour';
    end if;
    if new.start_time is not null then v_body := v_body || ' at ' || to_char(new.start_time, 'HH24:MI'); end if;
    if nullif(trim(new.venue), '') is not null then v_body := v_body || ' · ' || trim(new.venue); end if;

    for v_target_user in
      select distinct ucr.user_id
      from ihtcms.user_church_roles as ucr
      join push.subscriptions as s on s.church_id = ucr.church_id and s.user_id = ucr.user_id
      where ucr.church_id = new.church_id and ucr.is_active
        and ucr.role::text = any(new.notification_roles::text[])
    loop
      insert into push.notification_jobs (
        church_id, recipient_user_id, entity_type, entity_id, notification_kind,
        scheduled_at, title, body, target_url
      ) values (
        new.church_id, v_target_user.user_id, 'programme_item', new.id,
        v_reminder.notification_kind, v_reminder.scheduled_at,
        left(new.title, 120), left(v_body, 400), '/'
      )
      on conflict (church_id, entity_type, entity_id, notification_kind, recipient_user_id, scheduled_at) do nothing;
    end loop;
  end loop;
  return new;
end;
$$;
create trigger programme_items_queue_reminders
after insert or update of status, start_date, start_time, title, venue, notification_roles on ihtcms.programme_items
for each row execute function ihtcms.queue_programme_reminders();

-- The scheduled Edge Function reaches only this secret-gated worker interface;
-- it uses the public/anon key and has no service_role or direct table access.
create or replace function public.claim_ihtcms_push_deliveries(_worker_secret text, _batch_size integer default 100)
returns table (
  delivery_id uuid,
  endpoint text,
  p256dh text,
  auth_secret text,
  payload jsonb
)
language plpgsql
security definer
set search_path = pg_catalog, push, vault
as $$
declare
  v_expected_secret text;
begin
  select ds.decrypted_secret into v_expected_secret
  from vault.decrypted_secrets as ds
  where ds.name = 'ihtcms_push_dispatch_secret';
  if v_expected_secret is null or _worker_secret is distinct from v_expected_secret then
    raise exception using errcode = '42501', message = 'Push dispatcher is not authorized';
  end if;

  return query
  with due as (
    select d.id
    from push.notification_deliveries as d
    join push.notification_jobs as j on j.church_id = d.church_id and j.id = d.job_id
    where j.status = 'pending'
      and j.scheduled_at <= now()
      and d.attempts < 5
      and (
        (d.status = 'pending' and d.next_attempt_at <= now())
        or (d.status = 'processing' and d.lease_until < now())
      )
    order by j.scheduled_at, d.created_at
    for update of d skip locked
    limit greatest(1, least(coalesce(_batch_size, 100), 100))
  ), claimed as (
    update push.notification_deliveries as d
    set status = 'processing', attempts = d.attempts + 1,
        lease_until = now() + interval '3 minutes', updated_at = now()
    from due
    where d.id = due.id
    returning d.id, d.church_id, d.job_id, d.subscription_id
  )
  select c.id, s.endpoint, s.p256dh, s.auth_secret,
    jsonb_build_object('title', j.title, 'body', j.body, 'tag', j.id)
  from claimed as c
  join push.subscriptions as s on s.church_id = c.church_id and s.id = c.subscription_id
  join push.notification_jobs as j on j.church_id = c.church_id and j.id = c.job_id;
end;
$$;

create or replace function public.finish_ihtcms_push_delivery(
  _worker_secret text,
  _delivery_id uuid,
  _http_status integer
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, push, vault
as $$
declare
  v_expected_secret text;
  v_delivery push.notification_deliveries%rowtype;
  v_backoff_minutes integer;
begin
  select ds.decrypted_secret into v_expected_secret
  from vault.decrypted_secrets as ds
  where ds.name = 'ihtcms_push_dispatch_secret';
  if v_expected_secret is null or _worker_secret is distinct from v_expected_secret then
    raise exception using errcode = '42501', message = 'Push dispatcher is not authorized';
  end if;
  if _delivery_id is null then
    raise exception using errcode = '22023', message = 'A delivery identifier is required';
  end if;

  select d.* into v_delivery
  from push.notification_deliveries as d
  where d.id = _delivery_id and d.status = 'processing'
  for update;
  if not found then return; end if;

  if _http_status between 200 and 299 then
    update push.notification_deliveries
      set status = 'sent', last_http_status = _http_status, lease_until = null, updated_at = now()
      where id = _delivery_id;
  elsif _http_status in (404, 410) then
    update push.notification_deliveries
      set status = 'failed', last_http_status = _http_status, lease_until = null, updated_at = now()
      where id = _delivery_id;
    delete from push.subscriptions where id = v_delivery.subscription_id;
  elsif v_delivery.attempts >= 5 then
    update push.notification_deliveries
      set status = 'failed', last_http_status = _http_status, lease_until = null, updated_at = now()
      where id = _delivery_id;
  else
    v_backoff_minutes := least(60, (2 ^ greatest(v_delivery.attempts - 1, 0))::integer);
    update push.notification_deliveries
      set status = 'pending', last_http_status = _http_status,
          next_attempt_at = now() + make_interval(mins => v_backoff_minutes),
          lease_until = null, updated_at = now()
      where id = _delivery_id;
  end if;

  update push.notification_jobs as j
  set status = 'complete'
  where j.id = v_delivery.job_id and j.church_id = v_delivery.church_id and j.status = 'pending'
    and not exists (
      select 1 from push.notification_deliveries as d
      where d.job_id = j.id and d.church_id = j.church_id and d.status in ('pending', 'processing')
    );
end;
$$;

revoke all on function ihtcms.save_push_subscription(uuid, text, text, text) from public, anon;
revoke all on function ihtcms.remove_push_subscription(uuid, text) from public, anon;
revoke all on function ihtcms.consume_login_briefing(uuid) from public, anon;
grant execute on function ihtcms.save_push_subscription(uuid, text, text, text) to authenticated;
grant execute on function ihtcms.remove_push_subscription(uuid, text) to authenticated;
grant execute on function ihtcms.consume_login_briefing(uuid) to authenticated;
revoke all on function ihtcms.materialize_push_job_deliveries() from public, anon, authenticated, service_role;
revoke all on function ihtcms.queue_announcement_push() from public, anon, authenticated, service_role;
revoke all on function ihtcms.queue_programme_reminders() from public, anon, authenticated, service_role;
revoke all on function public.claim_ihtcms_push_deliveries(text, integer) from public, authenticated, service_role;
revoke all on function public.finish_ihtcms_push_delivery(text, uuid, integer) from public, authenticated, service_role;
grant execute on function public.claim_ihtcms_push_deliveries(text, integer) to anon;
grant execute on function public.finish_ihtcms_push_delivery(text, uuid, integer) to anon;

-- No service_role schema/table access to either private push storage or the
-- IHTCMS schema is added by this migration.
