-- IHTCMS initial relational model
-- IHTCMS objects live in their own schema so the CMS can coexist with other apps.
-- This migration does not alter existing public tables, policies, or Auth settings.

begin;

create schema if not exists ihtcms;

create type ihtcms.church_role as enum (
  'super_admin', 'pastor', 'admin', 'treasurer', 'usher', 'ministry_leader', 'viewer'
);
create type ihtcms.member_status as enum ('active', 'inactive', 'transferred', 'deceased');
create type ihtcms.member_gender as enum ('female', 'male', 'prefer_not_to_say');
create type ihtcms.attendance_mode as enum ('headcount', 'individual');
create type ihtcms.programme_status as enum ('planned', 'completed', 'cancelled');
create type ihtcms.transaction_type as enum ('income', 'expense');
create type ihtcms.visitor_status as enum ('new', 'contacted', 'connected', 'converted');
create type ihtcms.announcement_status as enum ('draft', 'published', 'archived');
create type ihtcms.registration_status as enum ('registered', 'waitlisted', 'cancelled', 'attended');

create table ihtcms.churches (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 160),
  location text,
  currency char(3) not null default 'GHS',
  timezone text not null default 'Africa/Accra',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint churches_currency_format check (currency ~ '^[A-Z]{3}$'),
  unique (id)
);

-- One profile per Supabase Auth identity. Authentication itself is delegated to Supabase Auth.
create table ihtcms.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A user may hold more than one role in a church. Membership is tenant-scoped.
create table ihtcms.user_church_roles (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references ihtcms.churches(id) on delete cascade,
  user_id uuid not null references ihtcms.profiles(id) on delete cascade,
  role ihtcms.church_role not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (church_id, user_id, role),
  unique (church_id, id)
);

create table ihtcms.households (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references ihtcms.churches(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  address text,
  primary_contact_member_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id)
);

create table ihtcms.members (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references ihtcms.churches(id) on delete cascade,
  household_id uuid,
  full_name text not null check (length(trim(full_name)) between 1 and 180),
  gender ihtcms.member_gender not null default 'prefer_not_to_say',
  date_of_birth date,
  phone text,
  email text,
  address text,
  member_since date not null default current_date,
  status ihtcms.member_status not null default 'active',
  created_by uuid references ihtcms.profiles(id) on delete set null,
  updated_by uuid references ihtcms.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (church_id, id),
  foreign key (church_id, household_id) references ihtcms.households(church_id, id) on delete set null (household_id)
);

-- Pastoral notes are physically separated so admin/usher/treasurer roles cannot read them by default.
create table ihtcms.pastoral_notes (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references ihtcms.churches(id) on delete cascade,
  member_id uuid not null,
  note text not null check (length(trim(note)) > 0),
  created_by uuid references ihtcms.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id),
  foreign key (church_id, member_id) references ihtcms.members(church_id, id) on delete cascade
);

alter table ihtcms.households
  add constraint households_primary_contact_fk
  foreign key (church_id, primary_contact_member_id) references ihtcms.members(church_id, id) on delete set null (primary_contact_member_id);

create table ihtcms.ministries (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references ihtcms.churches(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  description text,
  leader_user_id uuid references ihtcms.profiles(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id),
  unique (church_id, name)
);

create table ihtcms.ministry_memberships (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references ihtcms.churches(id) on delete cascade,
  ministry_id uuid not null,
  member_id uuid not null,
  joined_at date not null default current_date,
  ended_at date,
  role_label text,
  created_at timestamptz not null default now(),
  unique (church_id, ministry_id, member_id),
  foreign key (church_id, ministry_id) references ihtcms.ministries(church_id, id) on delete cascade,
  foreign key (church_id, member_id) references ihtcms.members(church_id, id) on delete cascade,
  check (ended_at is null or ended_at >= joined_at)
);

-- Service templates can be reused when recording a particular gathering.
create table ihtcms.services (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references ihtcms.churches(id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  service_type text not null default 'Sunday Service',
  start_time time,
  venue text,
  is_active boolean not null default true,
  created_by uuid references ihtcms.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id)
);

-- Ushers are assigned to particular service templates; assignment checks are enforced by RLS helpers.
create table ihtcms.service_user_assignments (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references ihtcms.churches(id) on delete cascade,
  service_id uuid not null,
  user_id uuid not null references ihtcms.profiles(id) on delete cascade,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (church_id, service_id, user_id),
  foreign key (church_id, service_id) references ihtcms.services(church_id, id) on delete cascade
);

create table ihtcms.attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references ihtcms.churches(id) on delete cascade,
  service_id uuid,
  title text not null check (length(trim(title)) > 0),
  service_type text not null default 'Sunday Service',
  service_date date not null,
  start_time time,
  venue text,
  mode ihtcms.attendance_mode not null,
  adults_count integer not null default 0 check (adults_count >= 0),
  children_count integer not null default 0 check (children_count >= 0),
  visitors_count integer not null default 0 check (visitors_count >= 0),
  captured_by uuid references ihtcms.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id),
  foreign key (church_id, service_id) references ihtcms.services(church_id, id) on delete set null (service_id),
  check (mode = 'headcount' or (adults_count = 0 and children_count = 0))
);

-- Individual identities are separate from anonymous headcounts to avoid inventing guest/member data.
create table ihtcms.attendance_records (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references ihtcms.churches(id) on delete cascade,
  session_id uuid not null,
  member_id uuid not null,
  checked_in_at timestamptz not null default now(),
  checked_in_by uuid references ihtcms.profiles(id) on delete set null,
  unique (church_id, session_id, member_id),
  foreign key (church_id, session_id) references ihtcms.attendance_sessions(church_id, id) on delete cascade,
  foreign key (church_id, member_id) references ihtcms.members(church_id, id) on delete cascade
);

create table ihtcms.programme_items (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references ihtcms.churches(id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  start_date date not null,
  end_date date,
  start_time time,
  venue text,
  description text,
  ministry_id uuid,
  ministry_label text,
  responsible_member_id uuid,
  responsible_user_id uuid references ihtcms.profiles(id) on delete set null,
  responsible_person text,
  status ihtcms.programme_status not null default 'planned',
  created_by uuid references ihtcms.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id),
  foreign key (church_id, ministry_id) references ihtcms.ministries(church_id, id) on delete set null (ministry_id),
  foreign key (church_id, responsible_member_id) references ihtcms.members(church_id, id) on delete set null (responsible_member_id),
  check (end_date is null or end_date >= start_date)
);

create table ihtcms.financial_categories (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references ihtcms.churches(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  transaction_type ihtcms.transaction_type not null,
  color text not null default '#238768',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (church_id, id),
  unique (church_id, name, transaction_type)
);

-- Seed useful ledger categories whenever a church workspace is provisioned.
create or replace function ihtcms.seed_default_financial_categories()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, ihtcms
as $$
begin
  insert into ihtcms.financial_categories (church_id, name, transaction_type, color)
  values
    (new.id, 'Tithes and offerings', 'income', '#1d7658'),
    (new.id, 'Donations', 'income', '#57b486'),
    (new.id, 'Fundraising', 'income', '#bd8d3f'),
    (new.id, 'Other income', 'income', '#799583'),
    (new.id, 'Welfare and care', 'expense', '#bd8d3f'),
    (new.id, 'Outreach and missions', 'expense', '#1d7658'),
    (new.id, 'Utilities', 'expense', '#6887a1'),
    (new.id, 'Other expense', 'expense', '#8b768d');
  return new;
end;
$$;
create trigger churches_seed_financial_categories after insert on ihtcms.churches
  for each row execute function ihtcms.seed_default_financial_categories();

-- Preserve transactions; void/reversal workflows should replace physical deletion in production.
create table ihtcms.financial_transactions (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references ihtcms.churches(id) on delete cascade,
  transaction_date date not null default current_date,
  transaction_type ihtcms.transaction_type not null,
  category_id uuid not null,
  amount numeric(14, 2) not null check (amount > 0),
  description text not null check (length(trim(description)) > 0),
  member_id uuid,
  service_id uuid,
  recorded_by uuid references ihtcms.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references ihtcms.profiles(id) on delete set null,
  unique (church_id, id),
  foreign key (church_id, category_id) references ihtcms.financial_categories(church_id, id) on delete restrict,
  foreign key (church_id, member_id) references ihtcms.members(church_id, id) on delete set null (member_id),
  foreign key (church_id, service_id) references ihtcms.services(church_id, id) on delete set null (service_id)
);

create table ihtcms.sermons (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references ihtcms.churches(id) on delete cascade,
  sermon_date date not null,
  start_time time,
  service_id uuid,
  preacher_member_id uuid,
  preacher_name text not null check (length(trim(preacher_name)) > 0),
  title text not null check (length(trim(title)) > 0),
  scripture_references text[] not null default '{}',
  summary text,
  tags text[] not null default '{}',
  media_url text,
  created_by uuid references ihtcms.profiles(id) on delete set null,
  updated_by uuid references ihtcms.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id),
  foreign key (church_id, service_id) references ihtcms.services(church_id, id) on delete set null (service_id),
  foreign key (church_id, preacher_member_id) references ihtcms.members(church_id, id) on delete set null (preacher_member_id)
);

create table ihtcms.visitors (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references ihtcms.churches(id) on delete cascade,
  full_name text not null check (length(trim(full_name)) > 0),
  first_visit_date date not null default current_date,
  phone text,
  email text,
  invited_by_member_id uuid,
  invited_by text,
  follow_up_status ihtcms.visitor_status not null default 'new',
  preferred_contact_method text,
  contact_consent boolean not null default false,
  notes text,
  converted_member_id uuid,
  created_by uuid references ihtcms.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id),
  foreign key (church_id, invited_by_member_id) references ihtcms.members(church_id, id) on delete set null (invited_by_member_id),
  foreign key (church_id, converted_member_id) references ihtcms.members(church_id, id) on delete set null (converted_member_id)
);

create table ihtcms.announcements (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references ihtcms.churches(id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  body text not null check (length(trim(body)) > 0),
  audience text not null default 'Everyone',
  status ihtcms.announcement_status not null default 'draft',
  published_at timestamptz,
  visible_until date,
  created_by uuid references ihtcms.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Phase 2/3 tables. These are modelled now but not exposed in the first UI release.
create table ihtcms.event_registrations (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references ihtcms.churches(id) on delete cascade,
  programme_item_id uuid not null,
  member_id uuid not null,
  status ihtcms.registration_status not null default 'registered',
  registered_at timestamptz not null default now(),
  notes text,
  unique (church_id, programme_item_id, member_id),
  foreign key (church_id, programme_item_id) references ihtcms.programme_items(church_id, id) on delete cascade,
  foreign key (church_id, member_id) references ihtcms.members(church_id, id) on delete cascade
);

create table ihtcms.volunteer_assignments (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references ihtcms.churches(id) on delete cascade,
  member_id uuid not null,
  programme_item_id uuid,
  service_id uuid,
  serving_role text not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'confirmed', 'declined', 'completed')),
  created_at timestamptz not null default now(),
  unique (church_id, id),
  foreign key (church_id, member_id) references ihtcms.members(church_id, id) on delete cascade,
  foreign key (church_id, programme_item_id) references ihtcms.programme_items(church_id, id) on delete cascade,
  foreign key (church_id, service_id) references ihtcms.services(church_id, id) on delete cascade,
  check (programme_item_id is not null or service_id is not null)
);

create table ihtcms.sermon_media (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references ihtcms.churches(id) on delete cascade,
  sermon_id uuid not null,
  media_type text not null check (media_type in ('audio', 'video', 'document', 'external_link')),
  storage_path text,
  external_url text,
  label text,
  created_by uuid references ihtcms.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (church_id, id),
  foreign key (church_id, sermon_id) references ihtcms.sermons(church_id, id) on delete cascade,
  check (storage_path is not null or external_url is not null)
);

-- Immutable audit metadata for sensitive membership and financial changes.
-- Do not place full pastoral notes, phone numbers or donor details in metadata.
create table ihtcms.audit_logs (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references ihtcms.churches(id) on delete cascade,
  actor_user_id uuid references ihtcms.profiles(id) on delete set null,
  actor_role ihtcms.church_role,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  summary text not null,
  metadata jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now()
);

create index members_church_status_name_idx on ihtcms.members (church_id, status, full_name);
create index members_church_phone_idx on ihtcms.members (church_id, phone) where phone is not null;
create index pastoral_notes_member_time_idx on ihtcms.pastoral_notes (church_id, member_id, created_at desc);
create index service_user_assignments_lookup_idx on ihtcms.service_user_assignments (church_id, user_id, service_id) where is_active;
create index attendance_sessions_church_date_idx on ihtcms.attendance_sessions (church_id, service_date desc);
create index attendance_records_church_member_idx on ihtcms.attendance_records (church_id, member_id);
create index programme_items_church_start_idx on ihtcms.programme_items (church_id, start_date, status);
create index financial_transactions_church_date_idx on ihtcms.financial_transactions (church_id, transaction_date desc) where voided_at is null;
create index sermons_church_date_idx on ihtcms.sermons (church_id, sermon_date desc);
create index visitors_church_follow_up_idx on ihtcms.visitors (church_id, follow_up_status, first_visit_date desc);
create index announcements_church_status_idx on ihtcms.announcements (church_id, status, published_at desc);
create index audit_logs_church_time_idx on ihtcms.audit_logs (church_id, occurred_at desc);

create or replace function ihtcms.set_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog, ihtcms
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger churches_set_updated_at before update on ihtcms.churches for each row execute function ihtcms.set_updated_at();
create trigger profiles_set_updated_at before update on ihtcms.profiles for each row execute function ihtcms.set_updated_at();
create trigger members_set_updated_at before update on ihtcms.members for each row execute function ihtcms.set_updated_at();
create trigger pastoral_notes_set_updated_at before update on ihtcms.pastoral_notes for each row execute function ihtcms.set_updated_at();
create trigger households_set_updated_at before update on ihtcms.households for each row execute function ihtcms.set_updated_at();
create trigger ministries_set_updated_at before update on ihtcms.ministries for each row execute function ihtcms.set_updated_at();
create trigger services_set_updated_at before update on ihtcms.services for each row execute function ihtcms.set_updated_at();
create trigger attendance_sessions_set_updated_at before update on ihtcms.attendance_sessions for each row execute function ihtcms.set_updated_at();
create trigger programme_items_set_updated_at before update on ihtcms.programme_items for each row execute function ihtcms.set_updated_at();
create trigger financial_transactions_set_updated_at before update on ihtcms.financial_transactions for each row execute function ihtcms.set_updated_at();
create trigger sermons_set_updated_at before update on ihtcms.sermons for each row execute function ihtcms.set_updated_at();
create trigger visitors_set_updated_at before update on ihtcms.visitors for each row execute function ihtcms.set_updated_at();
create trigger announcements_set_updated_at before update on ihtcms.announcements for each row execute function ihtcms.set_updated_at();

-- Tenant-aware authorization helpers. SECURITY DEFINER avoids recursive RLS checks on user_church_roles.
create or replace function ihtcms.has_church_role(_church_id uuid, _roles text[])
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, ihtcms
as $$
  select exists (
    select 1
    from ihtcms.user_church_roles as ucr
    where ucr.church_id = _church_id
      and ucr.user_id = auth.uid()
      and ucr.is_active
      and ucr.role::text = any(_roles)
  );
$$;

create or replace function ihtcms.has_church_access(_church_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, ihtcms
as $$
  select exists (
    select 1
    from ihtcms.user_church_roles as ucr
    where ucr.church_id = _church_id
      and ucr.user_id = auth.uid()
      and ucr.is_active
  );
$$;

-- Ushers may capture only service templates assigned to their user account.
create or replace function ihtcms.can_capture_attendance(_church_id uuid, _service_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, ihtcms
as $$
  select ihtcms.has_church_role(_church_id, array['super_admin','admin'])
    or (
      _service_id is not null
      and ihtcms.has_church_role(_church_id, array['usher'])
      and exists (
        select 1 from ihtcms.service_user_assignments as sua
        where sua.church_id = _church_id
          and sua.service_id = _service_id
          and sua.user_id = auth.uid()
          and sua.is_active
      )
    );
$$;

-- A ministry leader may manage programme items only for a ministry they lead.
create or replace function ihtcms.can_manage_ministry(_church_id uuid, _ministry_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, ihtcms
as $$
  select ihtcms.has_church_role(_church_id, array['super_admin','admin','pastor'])
    or (
      _ministry_id is not null
      and ihtcms.has_church_role(_church_id, array['ministry_leader'])
      and exists (
        select 1 from ihtcms.ministries as m
        where m.church_id = _church_id
          and m.id = _ministry_id
          and m.leader_user_id = auth.uid()
      )
    );
$$;

-- Least-privilege lookups used by attendance and finance screens instead of broad member reads.
create or replace function ihtcms.attendance_member_lookup(_church_id uuid, _service_id uuid)
returns table (member_id uuid, full_name text)
language sql
stable
security definer
set search_path = pg_catalog, ihtcms
as $$
  select m.id, m.full_name
  from ihtcms.members as m
  where m.church_id = _church_id
    and m.status = 'active'
    and ihtcms.can_capture_attendance(_church_id, _service_id);
$$;

create or replace function ihtcms.finance_member_lookup(_church_id uuid)
returns table (member_id uuid, full_name text)
language sql
stable
security definer
set search_path = pg_catalog, ihtcms
as $$
  select m.id, m.full_name
  from ihtcms.members as m
  where m.church_id = _church_id
    and m.status = 'active'
    and ihtcms.has_church_role(_church_id, array['super_admin','treasurer']);
$$;

-- Leadership may see month-level totals without receiving transaction-level finance access.
create or replace function ihtcms.finance_summary(_church_id uuid)
returns table (month_start date, income_total numeric, expense_total numeric)
language sql
stable
security definer
set search_path = pg_catalog, ihtcms
as $$
  select date_trunc('month', ft.transaction_date)::date,
         coalesce(sum(ft.amount) filter (where ft.transaction_type = 'income'), 0)::numeric,
         coalesce(sum(ft.amount) filter (where ft.transaction_type = 'expense'), 0)::numeric
  from ihtcms.financial_transactions as ft
  where ft.church_id = _church_id
    and ft.voided_at is null
    and ihtcms.has_church_role(_church_id, array['super_admin','pastor','treasurer'])
  group by date_trunc('month', ft.transaction_date)::date
  order by date_trunc('month', ft.transaction_date)::date desc;
$$;

-- Expose only the active-member aggregate to dashboard roles without exposing member rows.
create or replace function ihtcms.active_member_count(_church_id uuid)
returns bigint
language sql
stable
security definer
set search_path = pg_catalog, ihtcms
as $$
  select count(*)
  from ihtcms.members as m
  where m.church_id = _church_id
    and m.status = 'active'
    and ihtcms.has_church_access(_church_id);
$$;

-- Audit only IDs, action, and changed column names. Never snapshot full sensitive rows.
create or replace function ihtcms.audit_sensitive_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, ihtcms
as $$
declare
  target_church_id uuid;
  target_id uuid;
  action_label text;
  changed_columns text[] := '{}';
  actor_role_value ihtcms.church_role;
  new_row jsonb;
  old_row jsonb;
begin
  action_label := lower(tg_op);
  if tg_op = 'DELETE' then
    target_church_id := old.church_id;
    target_id := old.id;
    old_row := to_jsonb(old);
  else
    target_church_id := new.church_id;
    target_id := new.id;
    new_row := to_jsonb(new);
    if tg_op = 'UPDATE' then old_row := to_jsonb(old); end if;
  end if;

  if tg_op = 'UPDATE' then
    select coalesce(array_agg(n.key order by n.key), '{}')
      into changed_columns
      from jsonb_each(new_row) as n
      join jsonb_each(old_row) as o using (key)
      where n.value is distinct from o.value
        and n.key not in ('updated_at', 'updated_by');
  end if;

  select ucr.role into actor_role_value
  from ihtcms.user_church_roles as ucr
  where ucr.church_id = target_church_id and ucr.user_id = auth.uid() and ucr.is_active
  order by ucr.role
  limit 1;

  insert into ihtcms.audit_logs (church_id, actor_user_id, actor_role, action, entity_type, entity_id, summary, metadata)
  values (
    target_church_id,
    auth.uid(),
    actor_role_value,
    action_label,
    tg_table_name,
    target_id,
    initcap(action_label) || ' ' || replace(tg_table_name, '_', ' '),
    jsonb_build_object('changed_columns', changed_columns)
  );

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger members_audit after insert or update or delete on ihtcms.members for each row execute function ihtcms.audit_sensitive_change();
create trigger pastoral_notes_audit after insert or update or delete on ihtcms.pastoral_notes for each row execute function ihtcms.audit_sensitive_change();
create trigger finance_audit after insert or update or delete on ihtcms.financial_transactions for each row execute function ihtcms.audit_sensitive_change();
create trigger attendance_sessions_audit after insert or update or delete on ihtcms.attendance_sessions for each row execute function ihtcms.audit_sensitive_change();
create trigger attendance_records_audit after insert or update or delete on ihtcms.attendance_records for each row execute function ihtcms.audit_sensitive_change();
create trigger programme_items_audit after insert or update or delete on ihtcms.programme_items for each row execute function ihtcms.audit_sensitive_change();
create trigger sermons_audit after insert or update or delete on ihtcms.sermons for each row execute function ihtcms.audit_sensitive_change();
create trigger visitors_audit after insert or update or delete on ihtcms.visitors for each row execute function ihtcms.audit_sensitive_change();
create trigger announcements_audit after insert or update or delete on ihtcms.announcements for each row execute function ihtcms.audit_sensitive_change();

-- Keep visitor conversion atomic while respecting the membership-write boundary.
create or replace function ihtcms.convert_visitor(_church_id uuid, _visitor_id uuid)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, ihtcms
as $$
declare
  visitor_row ihtcms.visitors%rowtype;
  new_member_id uuid;
begin
  if not ihtcms.has_church_role(_church_id, array['super_admin','admin']) then
    raise exception using errcode = '42501', message = 'Member management access required';
  end if;

  select * into visitor_row
  from ihtcms.visitors
  where id = _visitor_id and church_id = _church_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Visitor record not found';
  end if;
  if visitor_row.converted_member_id is not null then
    return visitor_row.converted_member_id;
  end if;

  insert into ihtcms.members (church_id, full_name, gender, phone, email, member_since, status, created_by)
  values (_church_id, visitor_row.full_name, 'prefer_not_to_say', visitor_row.phone, visitor_row.email, current_date, 'active', auth.uid())
  returning id into new_member_id;

  update ihtcms.visitors
  set follow_up_status = 'converted', converted_member_id = new_member_id, updated_at = now()
  where id = _visitor_id and church_id = _church_id;

  return new_member_id;
end;
$$;

alter table ihtcms.churches enable row level security;
alter table ihtcms.profiles enable row level security;
alter table ihtcms.user_church_roles enable row level security;
alter table ihtcms.households enable row level security;
alter table ihtcms.members enable row level security;
alter table ihtcms.pastoral_notes enable row level security;
alter table ihtcms.ministries enable row level security;
alter table ihtcms.ministry_memberships enable row level security;
alter table ihtcms.services enable row level security;
alter table ihtcms.service_user_assignments enable row level security;
alter table ihtcms.attendance_sessions enable row level security;
alter table ihtcms.attendance_records enable row level security;
alter table ihtcms.programme_items enable row level security;
alter table ihtcms.financial_categories enable row level security;
alter table ihtcms.financial_transactions enable row level security;
alter table ihtcms.sermons enable row level security;
alter table ihtcms.visitors enable row level security;
alter table ihtcms.announcements enable row level security;
alter table ihtcms.event_registrations enable row level security;
alter table ihtcms.volunteer_assignments enable row level security;
alter table ihtcms.sermon_media enable row level security;
alter table ihtcms.audit_logs enable row level security;

create policy churches_read_member on ihtcms.churches for select to authenticated using (ihtcms.has_church_access(id));
create policy churches_update_admin on ihtcms.churches for update to authenticated using (ihtcms.has_church_role(id, array['super_admin'])) with check (ihtcms.has_church_role(id, array['super_admin']));

create policy profiles_read_self on ihtcms.profiles for select to authenticated using (id = auth.uid());
create policy profiles_add_self on ihtcms.profiles for insert to authenticated with check (id = auth.uid());
create policy profiles_update_self on ihtcms.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy church_roles_read_self_or_admin on ihtcms.user_church_roles for select to authenticated using (user_id = auth.uid() or ihtcms.has_church_role(church_id, array['super_admin']));
create policy church_roles_manage_admin on ihtcms.user_church_roles for all to authenticated using (ihtcms.has_church_role(church_id, array['super_admin'])) with check (ihtcms.has_church_role(church_id, array['super_admin']));

create policy households_read on ihtcms.households for select to authenticated using (ihtcms.has_church_role(church_id, array['super_admin','pastor','admin']));
create policy households_add on ihtcms.households for insert to authenticated with check (ihtcms.has_church_role(church_id, array['super_admin','admin']));
create policy households_update on ihtcms.households for update to authenticated using (ihtcms.has_church_role(church_id, array['super_admin','admin','pastor'])) with check (ihtcms.has_church_role(church_id, array['super_admin','admin','pastor']));

create policy members_read on ihtcms.members for select to authenticated using (ihtcms.has_church_role(church_id, array['super_admin','pastor','admin']));
create policy members_add on ihtcms.members for insert to authenticated with check (ihtcms.has_church_role(church_id, array['super_admin','admin']));
create policy members_update on ihtcms.members for update to authenticated using (ihtcms.has_church_role(church_id, array['super_admin','admin'])) with check (ihtcms.has_church_role(church_id, array['super_admin','admin']));
create policy pastoral_notes_read on ihtcms.pastoral_notes for select to authenticated using (ihtcms.has_church_role(church_id, array['super_admin','pastor']));
create policy pastoral_notes_add on ihtcms.pastoral_notes for insert to authenticated with check (ihtcms.has_church_role(church_id, array['super_admin','pastor']));
create policy pastoral_notes_update on ihtcms.pastoral_notes for update to authenticated using (ihtcms.has_church_role(church_id, array['super_admin','pastor'])) with check (ihtcms.has_church_role(church_id, array['super_admin','pastor']));

create policy ministries_read on ihtcms.ministries for select to authenticated using (ihtcms.has_church_access(church_id));
create policy ministries_manage on ihtcms.ministries for all to authenticated using (ihtcms.has_church_role(church_id, array['super_admin','admin','pastor'])) with check (ihtcms.has_church_role(church_id, array['super_admin','admin','pastor']));
create policy ministry_memberships_read_admin on ihtcms.ministry_memberships for select to authenticated using (ihtcms.has_church_role(church_id, array['super_admin','admin','pastor']));
create policy ministry_memberships_manage on ihtcms.ministry_memberships for all to authenticated using (ihtcms.has_church_role(church_id, array['super_admin','admin','pastor'])) with check (ihtcms.has_church_role(church_id, array['super_admin','admin','pastor']));

create policy services_read on ihtcms.services for select to authenticated using (ihtcms.has_church_access(church_id));
create policy services_manage on ihtcms.services for all to authenticated using (ihtcms.has_church_role(church_id, array['super_admin','admin','pastor'])) with check (ihtcms.has_church_role(church_id, array['super_admin','admin','pastor']));
create policy service_user_assignments_read on ihtcms.service_user_assignments for select to authenticated using (user_id = auth.uid() or ihtcms.has_church_role(church_id, array['super_admin','admin']));
create policy service_user_assignments_manage on ihtcms.service_user_assignments for all to authenticated using (ihtcms.has_church_role(church_id, array['super_admin','admin'])) with check (ihtcms.has_church_role(church_id, array['super_admin','admin']));

create policy attendance_sessions_read on ihtcms.attendance_sessions for select to authenticated using (ihtcms.has_church_access(church_id));
create policy attendance_sessions_add on ihtcms.attendance_sessions for insert to authenticated with check (ihtcms.can_capture_attendance(church_id, service_id));
create policy attendance_sessions_update on ihtcms.attendance_sessions for update to authenticated using (ihtcms.can_capture_attendance(church_id, service_id)) with check (ihtcms.can_capture_attendance(church_id, service_id));
create policy attendance_records_read on ihtcms.attendance_records for select to authenticated using (ihtcms.has_church_role(church_id, array['super_admin','admin','pastor']) or ihtcms.can_capture_attendance(church_id, (select s.service_id from ihtcms.attendance_sessions as s where s.id = session_id and s.church_id = attendance_records.church_id)));
create policy attendance_records_add on ihtcms.attendance_records for insert to authenticated with check (ihtcms.can_capture_attendance(church_id, (select s.service_id from ihtcms.attendance_sessions as s where s.id = session_id and s.church_id = attendance_records.church_id)));
create policy attendance_records_remove on ihtcms.attendance_records for delete to authenticated using (ihtcms.can_capture_attendance(church_id, (select s.service_id from ihtcms.attendance_sessions as s where s.id = session_id and s.church_id = attendance_records.church_id)));

create policy programme_read on ihtcms.programme_items for select to authenticated using (
  ihtcms.has_church_role(church_id, array['super_admin','admin','pastor','viewer'])
  or ihtcms.can_manage_ministry(church_id, ministry_id)
);
create policy programme_add on ihtcms.programme_items for insert to authenticated with check (ihtcms.can_manage_ministry(church_id, ministry_id));
create policy programme_update on ihtcms.programme_items for update to authenticated using (ihtcms.can_manage_ministry(church_id, ministry_id)) with check (ihtcms.can_manage_ministry(church_id, ministry_id));

create policy finance_categories_read on ihtcms.financial_categories for select to authenticated using (ihtcms.has_church_role(church_id, array['super_admin','treasurer']));
create policy finance_categories_manage on ihtcms.financial_categories for all to authenticated using (ihtcms.has_church_role(church_id, array['super_admin','treasurer'])) with check (ihtcms.has_church_role(church_id, array['super_admin','treasurer']));
create policy finance_transactions_read on ihtcms.financial_transactions for select to authenticated using (ihtcms.has_church_role(church_id, array['super_admin','treasurer']));
create policy finance_transactions_add on ihtcms.financial_transactions for insert to authenticated with check (ihtcms.has_church_role(church_id, array['super_admin','treasurer']));
create policy finance_transactions_update on ihtcms.financial_transactions for update to authenticated using (ihtcms.has_church_role(church_id, array['super_admin','treasurer'])) with check (ihtcms.has_church_role(church_id, array['super_admin','treasurer']));

create policy sermons_read on ihtcms.sermons for select to authenticated using (ihtcms.has_church_access(church_id));
create policy sermons_add on ihtcms.sermons for insert to authenticated with check (ihtcms.has_church_role(church_id, array['super_admin','pastor','admin']));
create policy sermons_update on ihtcms.sermons for update to authenticated using (ihtcms.has_church_role(church_id, array['super_admin','pastor','admin'])) with check (ihtcms.has_church_role(church_id, array['super_admin','pastor','admin']));

create policy visitors_read on ihtcms.visitors for select to authenticated using (ihtcms.has_church_role(church_id, array['super_admin','pastor','admin']));
create policy visitors_add on ihtcms.visitors for insert to authenticated with check (ihtcms.has_church_role(church_id, array['super_admin','pastor','admin']));
create policy visitors_update on ihtcms.visitors for update to authenticated using (ihtcms.has_church_role(church_id, array['super_admin','pastor','admin'])) with check (ihtcms.has_church_role(church_id, array['super_admin','pastor','admin']));

create policy announcements_read on ihtcms.announcements for select to authenticated using (
  ihtcms.has_church_role(church_id, array['super_admin','pastor','admin'])
  or (status = 'published' and (visible_until is null or visible_until >= current_date) and ihtcms.has_church_access(church_id))
);
create policy announcements_add on ihtcms.announcements for insert to authenticated with check (ihtcms.has_church_role(church_id, array['super_admin','pastor','admin']));
create policy announcements_update on ihtcms.announcements for update to authenticated using (ihtcms.has_church_role(church_id, array['super_admin','pastor','admin'])) with check (ihtcms.has_church_role(church_id, array['super_admin','pastor','admin']));

create policy event_registrations_read on ihtcms.event_registrations for select to authenticated using (ihtcms.has_church_role(church_id, array['super_admin','admin','pastor']));
create policy event_registrations_manage on ihtcms.event_registrations for all to authenticated using (ihtcms.has_church_role(church_id, array['super_admin','admin','pastor'])) with check (ihtcms.has_church_role(church_id, array['super_admin','admin','pastor']));
create policy volunteer_assignments_read on ihtcms.volunteer_assignments for select to authenticated using (ihtcms.has_church_role(church_id, array['super_admin','admin','pastor']));
create policy volunteer_assignments_manage on ihtcms.volunteer_assignments for all to authenticated using (ihtcms.has_church_role(church_id, array['super_admin','admin','pastor'])) with check (ihtcms.has_church_role(church_id, array['super_admin','admin','pastor']));
create policy sermon_media_read on ihtcms.sermon_media for select to authenticated using (ihtcms.has_church_access(church_id));
create policy sermon_media_manage on ihtcms.sermon_media for all to authenticated using (ihtcms.has_church_role(church_id, array['super_admin','pastor','admin'])) with check (ihtcms.has_church_role(church_id, array['super_admin','pastor','admin']));

create policy audit_logs_read on ihtcms.audit_logs for select to authenticated using (
  ihtcms.has_church_role(church_id, array['super_admin'])
  or (entity_type = 'financial_transactions' and ihtcms.has_church_role(church_id, array['treasurer']))
  or (entity_type = 'members' and ihtcms.has_church_role(church_id, array['admin','pastor']))
  or (entity_type = 'pastoral_notes' and ihtcms.has_church_role(church_id, array['pastor']))
  or (entity_type in ('attendance_sessions','attendance_records','programme_items','sermons','visitors','announcements') and ihtcms.has_church_role(church_id, array['admin','pastor']))
);
revoke insert, update, delete on ihtcms.audit_logs from anon, authenticated;

-- Grant only the isolated IHTCMS schema; do not alter privileges on the shared public schema.
revoke execute on function ihtcms.set_updated_at() from public, anon, authenticated;
revoke execute on function ihtcms.audit_sensitive_change() from public, anon, authenticated;
revoke execute on function ihtcms.seed_default_financial_categories() from public, anon, authenticated;
revoke execute on function ihtcms.has_church_role(uuid, text[]) from public, anon;
revoke execute on function ihtcms.has_church_access(uuid) from public, anon;
revoke execute on function ihtcms.can_capture_attendance(uuid, uuid) from public, anon;
revoke execute on function ihtcms.can_manage_ministry(uuid, uuid) from public, anon;
revoke execute on function ihtcms.attendance_member_lookup(uuid, uuid) from public, anon;
revoke execute on function ihtcms.finance_member_lookup(uuid) from public, anon;
revoke execute on function ihtcms.finance_summary(uuid) from public, anon;
revoke execute on function ihtcms.active_member_count(uuid) from public, anon;
revoke execute on function ihtcms.convert_visitor(uuid, uuid) from public, anon;
grant usage on schema ihtcms to authenticated;
grant select, insert, update, delete on all tables in schema ihtcms to authenticated;
revoke insert, update, delete on ihtcms.audit_logs from anon, authenticated;
grant execute on function ihtcms.has_church_role(uuid, text[]) to authenticated;
grant execute on function ihtcms.has_church_access(uuid) to authenticated;
grant execute on function ihtcms.can_capture_attendance(uuid, uuid) to authenticated;
grant execute on function ihtcms.can_manage_ministry(uuid, uuid) to authenticated;
grant execute on function ihtcms.attendance_member_lookup(uuid, uuid) to authenticated;
grant execute on function ihtcms.finance_member_lookup(uuid) to authenticated;
grant execute on function ihtcms.finance_summary(uuid) to authenticated;
grant execute on function ihtcms.active_member_count(uuid) to authenticated;
grant execute on function ihtcms.convert_visitor(uuid, uuid) to authenticated;

-- Preserve the project's current PostgREST schemas and append IHTCMS for typed API access.
do $$
declare
  exposed_schemas text;
begin
  select substring(cfg.setting from '^pgrst\.db_schemas=(.*)$')
    into exposed_schemas
    from pg_catalog.pg_roles as r
    cross join lateral unnest(coalesce(r.rolconfig, array[]::text[])) as cfg(setting)
   where r.rolname = 'authenticator'
     and cfg.setting like 'pgrst.db_schemas=%'
   limit 1;

  exposed_schemas := replace(coalesce(exposed_schemas, 'public'), ' ', '');
  -- graphql_public is part of this project's existing PostgREST exposure; retain it when present.
  if to_regnamespace('graphql_public') is not null
     and not ('graphql_public' = any(string_to_array(exposed_schemas, ','))) then
    exposed_schemas := exposed_schemas || ',graphql_public';
  end if;
  if not ('ihtcms' = any(string_to_array(exposed_schemas, ','))) then
    execute format('alter role authenticator set pgrst.db_schemas = %L', exposed_schemas || ',ihtcms');
    perform pg_notify('pgrst', 'reload config');
  end if;
end;
$$;

commit;
