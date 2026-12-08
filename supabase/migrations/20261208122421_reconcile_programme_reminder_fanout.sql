-- Ensure programme reminders are queued for every active selected-role user,
-- even if they opt in after the programme item is created. Only pending
-- scheduled items are materialized to a user's device when that subscription
-- is saved, so announcements published before opt-in are not replayed.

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

drop trigger if exists push_job_materialize_deliveries on push.notification_jobs;
create trigger push_job_materialize_deliveries
after insert or update of status on push.notification_jobs
for each row execute function ihtcms.materialize_push_job_deliveries();

create or replace function ihtcms.materialize_programme_subscription_deliveries()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, ihtcms, push
as $$
begin
  insert into push.notification_deliveries (church_id, job_id, subscription_id)
  select j.church_id, j.id, new.id
  from push.notification_jobs as j
  where j.church_id = new.church_id
    and j.recipient_user_id = new.user_id
    and j.entity_type = 'programme_item'
    and j.notification_kind in ('programme_24h', 'programme_1h')
    and j.status = 'pending'
    and j.scheduled_at > now()
  on conflict (job_id, subscription_id) do nothing;
  return new;
end;
$$;

drop trigger if exists push_subscription_materialize_programme_reminders on push.subscriptions;
create trigger push_subscription_materialize_programme_reminders
after insert or update on push.subscriptions
for each row execute function ihtcms.materialize_programme_subscription_deliveries();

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
      where ucr.church_id = new.church_id and ucr.is_active
        and ucr.role::text = any(new.notification_roles::text[])
    loop
      insert into push.notification_jobs as existing_job (
        church_id, recipient_user_id, entity_type, entity_id, notification_kind,
        scheduled_at, title, body, target_url
      ) values (
        new.church_id, v_target_user.user_id, 'programme_item', new.id,
        v_reminder.notification_kind, v_reminder.scheduled_at,
        left(new.title, 120), left(v_body, 400), '/'
      )
      on conflict (church_id, entity_type, entity_id, notification_kind, recipient_user_id, scheduled_at)
      do update set title = excluded.title,
                    body = excluded.body,
                    target_url = excluded.target_url,
                    status = 'pending'
      where existing_job.status = 'cancelled';
    end loop;
  end loop;
  return new;
end;
$$;

revoke all on function ihtcms.materialize_push_job_deliveries() from public, anon, authenticated, service_role;
revoke all on function ihtcms.materialize_programme_subscription_deliveries() from public, anon, authenticated, service_role;
revoke all on function ihtcms.queue_programme_reminders() from public, anon, authenticated, service_role;
