-- IHTCMS initial relational model
-- Apply to a NEW Supabase project after reviewing the production checklist.
-- This migration is intentionally committed as a file; it is not applied to any
-- connected Supabase project by this repository build.

begin;

create extension if not exists pgcrypto;

create type public.church_role as enum (
  'super_admin', 'pastor', 'admin', 'treasurer', 'usher', 'ministry_leader', 'viewer'
);
create type public.member_status as enum ('active', 'inactive', 'transferred', 'deceased');
create type public.member_gender as enum ('female', 'male', 'prefer_not_to_say');
create type public.attendance_mode as enum ('headcount', 'individual');
create type public.programme_status as enum ('planned', 'completed', 'cancelled');
create type public.transaction_type as enum ('income', 'expense');
create type public.visitor_status as enum ('new', 'contacted', 'connected', 'converted');
create type public.announcement_status as enum ('draft', 'published', 'archived');
create type public.registration_status as enum ('registered', 'waitlisted', 'cancelled', 'attended');

create table public.churches (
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
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A user may hold more than one role in a church. Membership is tenant-scoped.
create table public.user_church_roles (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.church_role not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (church_id, user_id, role),
  unique (church_id, id)
);

create table public.households (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  address text,
  primary_contact_member_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id)
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  household_id uuid,
  full_name text not null check (length(trim(full_name)) between 1 and 180),
  gender public.member_gender not null default 'prefer_not_to_say',
  date_of_birth date,
  phone text,
  email text,
  address text,
  member_since date not null default current_date,
  status public.member_status not null default 'active',
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (church_id, id),
  foreign key (church_id, household_id) references public.households(church_id, id) on delete set null (household_id)
);

-- Pastoral notes are physically separated so admin/usher/treasurer roles cannot read them by default.
create table public.pastoral_notes (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  member_id uuid not null,
  note text not null check (length(trim(note)) > 0),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id),
  foreign key (church_id, member_id) references public.members(church_id, id) on delete cascade
);

alter table public.households
  add constraint households_primary_contact_fk
  foreign key (church_id, primary_contact_member_id) references public.members(church_id, id) on delete set null (primary_contact_member_id);

create table public.ministries (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  description text,
  leader_user_id uuid references public.profiles(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id),
  unique (church_id, name)
);

create table public.ministry_memberships (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  ministry_id uuid not null,
  member_id uuid not null,
  joined_at date not null default current_date,
  ended_at date,
  role_label text,
  created_at timestamptz not null default now(),
  unique (church_id, ministry_id, member_id),
  foreign key (church_id, ministry_id) references public.ministries(church_id, id) on delete cascade,
  foreign key (church_id, member_id) references public.members(church_id, id) on delete cascade,
  check (ended_at is null or ended_at >= joined_at)
);

-- Service templates can be reused when recording a particular gathering.
create table public.services (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  service_type text not null default 'Sunday Service',
  start_time time,
  venue text,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id)
);

-- Ushers are assigned to particular service templates; assignment checks are enforced by RLS helpers.
create table public.service_user_assignments (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  service_id uuid not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (church_id, service_id, user_id),
  foreign key (church_id, service_id) references public.services(church_id, id) on delete cascade
);

create table public.attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  service_id uuid,
  title text not null check (length(trim(title)) > 0),
  service_type text not null default 'Sunday Service',
  service_date date not null,
  start_time time,
  venue text,
  mode public.attendance_mode not null,
  adults_count integer not null default 0 check (adults_count >= 0),
  children_count integer not null default 0 check (children_count >= 0),
  visitors_count integer not null default 0 check (visitors_count >= 0),
  captured_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id),
  foreign key (church_id, service_id) references public.services(church_id, id) on delete set null (service_id),
  check (mode = 'headcount' or (adults_count = 0 and children_count = 0))
);

-- Individual identities are separate from anonymous headcounts to avoid inventing guest/member data.
create table public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  session_id uuid not null,
  member_id uuid not null,
  checked_in_at timestamptz not null default now(),
  checked_in_by uuid references public.profiles(id) on delete set null,
  unique (church_id, session_id, member_id),
  foreign key (church_id, session_id) references public.attendance_sessions(church_id, id) on delete cascade,
  foreign key (church_id, member_id) references public.members(church_id, id) on delete cascade
);

create table public.programme_items (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  start_date date not null,
  end_date date,
  start_time time,
  venue text,
  description text,
  ministry_id uuid,
  responsible_member_id uuid,
  responsible_user_id uuid references public.profiles(id) on delete set null,
  status public.programme_status not null default 'planned',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id),
  foreign key (church_id, ministry_id) references public.ministries(church_id, id) on delete set null (ministry_id),
  foreign key (church_id, responsible_member_id) references public.members(church_id, id) on delete set null (responsible_member_id),
  check (end_date is null or end_date >= start_date)
);

create table public.financial_categories (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  transaction_type public.transaction_type not null,
  color text not null default '#238768',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (church_id, id),
  unique (church_id, name, transaction_type)
);

-- Preserve transactions; void/reversal workflows should replace physical deletion in production.
create table public.financial_transactions (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  transaction_date date not null default current_date,
  transaction_type public.transaction_type not null,
  category_id uuid not null,
  amount numeric(14, 2) not null check (amount > 0),
  description text not null check (length(trim(description)) > 0),
  member_id uuid,
  service_id uuid,
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references public.profiles(id) on delete set null,
  unique (church_id, id),
  foreign key (church_id, category_id) references public.financial_categories(church_id, id) on delete restrict,
  foreign key (church_id, member_id) references public.members(church_id, id) on delete set null (member_id),
  foreign key (church_id, service_id) references public.services(church_id, id) on delete set null (service_id)
);

create table public.sermons (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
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
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id),
  foreign key (church_id, service_id) references public.services(church_id, id) on delete set null (service_id),
  foreign key (church_id, preacher_member_id) references public.members(church_id, id) on delete set null (preacher_member_id)
);

create table public.visitors (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  full_name text not null check (length(trim(full_name)) > 0),
  first_visit_date date not null default current_date,
  phone text,
  email text,
  invited_by_member_id uuid,
  follow_up_status public.visitor_status not null default 'new',
  preferred_contact_method text,
  contact_consent boolean not null default false,
  notes text,
  converted_member_id uuid,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (church_id, id),
  foreign key (church_id, invited_by_member_id) references public.members(church_id, id) on delete set null (invited_by_member_id),
  foreign key (church_id, converted_member_id) references public.members(church_id, id) on delete set null (converted_member_id)
);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  body text not null check (length(trim(body)) > 0),
  audience text not null default 'Everyone',
  status public.announcement_status not null default 'draft',
  published_at timestamptz,
  visible_until date,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Phase 2/3 tables. These are modelled now but not exposed in the first UI release.
create table public.event_registrations (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  programme_item_id uuid not null,
  member_id uuid not null,
  status public.registration_status not null default 'registered',
  registered_at timestamptz not null default now(),
  notes text,
  unique (church_id, programme_item_id, member_id),
  foreign key (church_id, programme_item_id) references public.programme_items(church_id, id) on delete cascade,
  foreign key (church_id, member_id) references public.members(church_id, id) on delete cascade
);

create table public.volunteer_assignments (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  member_id uuid not null,
  programme_item_id uuid,
  service_id uuid,
  serving_role text not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'confirmed', 'declined', 'completed')),
  created_at timestamptz not null default now(),
  unique (church_id, id),
  foreign key (church_id, member_id) references public.members(church_id, id) on delete cascade,
  foreign key (church_id, programme_item_id) references public.programme_items(church_id, id) on delete cascade,
  foreign key (church_id, service_id) references public.services(church_id, id) on delete cascade,
  check (programme_item_id is not null or service_id is not null)
);

create table public.sermon_media (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  sermon_id uuid not null,
  media_type text not null check (media_type in ('audio', 'video', 'document', 'external_link')),
  storage_path text,
  external_url text,
  label text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (church_id, id),
  foreign key (church_id, sermon_id) references public.sermons(church_id, id) on delete cascade,
  check (storage_path is not null or external_url is not null)
);

-- Immutable audit metadata for sensitive membership and financial changes.
-- Do not place full pastoral notes, phone numbers or donor details in metadata.
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  actor_user_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  summary text not null,
  metadata jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now()
);

create index members_church_status_name_idx on public.members (church_id, status, full_name);
create index members_church_phone_idx on public.members (church_id, phone) where phone is not null;
create index pastoral_notes_member_time_idx on public.pastoral_notes (church_id, member_id, created_at desc);
create index service_user_assignments_lookup_idx on public.service_user_assignments (church_id, user_id, service_id) where is_active;
create index attendance_sessions_church_date_idx on public.attendance_sessions (church_id, service_date desc);
create index attendance_records_church_member_idx on public.attendance_records (church_id, member_id);
create index programme_items_church_start_idx on public.programme_items (church_id, start_date, status);
create index financial_transactions_church_date_idx on public.financial_transactions (church_id, transaction_date desc) where voided_at is null;
create index sermons_church_date_idx on public.sermons (church_id, sermon_date desc);
create index visitors_church_follow_up_idx on public.visitors (church_id, follow_up_status, first_visit_date desc);
create index announcements_church_status_idx on public.announcements (church_id, status, published_at desc);
create index audit_logs_church_time_idx on public.audit_logs (church_id, occurred_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger churches_set_updated_at before update on public.churches for each row execute function public.set_updated_at();
create trigger profiles_set_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger members_set_updated_at before update on public.members for each row execute function public.set_updated_at();
create trigger pastoral_notes_set_updated_at before update on public.pastoral_notes for each row execute function public.set_updated_at();
create trigger households_set_updated_at before update on public.households for each row execute function public.set_updated_at();
create trigger ministries_set_updated_at before update on public.ministries for each row execute function public.set_updated_at();
create trigger services_set_updated_at before update on public.services for each row execute function public.set_updated_at();
create trigger attendance_sessions_set_updated_at before update on public.attendance_sessions for each row execute function public.set_updated_at();
create trigger programme_items_set_updated_at before update on public.programme_items for each row execute function public.set_updated_at();
create trigger financial_transactions_set_updated_at before update on public.financial_transactions for each row execute function public.set_updated_at();
create trigger sermons_set_updated_at before update on public.sermons for each row execute function public.set_updated_at();
create trigger visitors_set_updated_at before update on public.visitors for each row execute function public.set_updated_at();
create trigger announcements_set_updated_at before update on public.announcements for each row execute function public.set_updated_at();

-- Supabase Auth profile bootstrap.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), new.email)
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

create trigger on_auth_user_created_profile
after insert on auth.users
for each row execute function public.handle_new_auth_user();

-- Tenant-aware authorization helpers. SECURITY DEFINER avoids recursive RLS checks on user_church_roles.
create or replace function public.has_church_role(_church_id uuid, _roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_church_roles as ucr
    where ucr.church_id = _church_id
      and ucr.user_id = auth.uid()
      and ucr.is_active
      and ucr.role::text = any(_roles)
  );
$$;

create or replace function public.has_church_access(_church_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_church_roles as ucr
    where ucr.church_id = _church_id
      and ucr.user_id = auth.uid()
      and ucr.is_active
  );
$$;

-- Ushers may capture only service templates assigned to their user account.
create or replace function public.can_capture_attendance(_church_id uuid, _service_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_church_role(_church_id, array['super_admin','admin'])
    or (
      _service_id is not null
      and public.has_church_role(_church_id, array['usher'])
      and exists (
        select 1 from public.service_user_assignments as sua
        where sua.church_id = _church_id
          and sua.service_id = _service_id
          and sua.user_id = auth.uid()
          and sua.is_active
      )
    );
$$;

-- A ministry leader may manage programme items only for a ministry they lead.
create or replace function public.can_manage_ministry(_church_id uuid, _ministry_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_church_role(_church_id, array['super_admin','admin','pastor'])
    or (
      _ministry_id is not null
      and public.has_church_role(_church_id, array['ministry_leader'])
      and exists (
        select 1 from public.ministries as m
        where m.church_id = _church_id
          and m.id = _ministry_id
          and m.leader_user_id = auth.uid()
      )
    );
$$;

-- Least-privilege lookups used by attendance and finance screens instead of broad member reads.
create or replace function public.attendance_member_lookup(_church_id uuid, _service_id uuid)
returns table (member_id uuid, full_name text)
language sql
stable
security definer
set search_path = public
as $$
  select m.id, m.full_name
  from public.members as m
  where m.church_id = _church_id
    and m.status = 'active'
    and public.can_capture_attendance(_church_id, _service_id);
$$;

create or replace function public.finance_member_lookup(_church_id uuid)
returns table (member_id uuid, full_name text)
language sql
stable
security definer
set search_path = public
as $$
  select m.id, m.full_name
  from public.members as m
  where m.church_id = _church_id
    and m.status = 'active'
    and public.has_church_role(_church_id, array['super_admin','treasurer']);
$$;

-- Leadership may see month-level totals without receiving transaction-level finance access.
create or replace function public.finance_summary(_church_id uuid)
returns table (month_start date, income_total numeric, expense_total numeric)
language sql
stable
security definer
set search_path = public
as $$
  select date_trunc('month', ft.transaction_date)::date,
         coalesce(sum(ft.amount) filter (where ft.transaction_type = 'income'), 0)::numeric,
         coalesce(sum(ft.amount) filter (where ft.transaction_type = 'expense'), 0)::numeric
  from public.financial_transactions as ft
  where ft.church_id = _church_id
    and ft.voided_at is null
    and public.has_church_role(_church_id, array['super_admin','pastor','treasurer'])
  group by date_trunc('month', ft.transaction_date)::date
  order by date_trunc('month', ft.transaction_date)::date desc;
$$;

-- Audit only IDs, action, and changed column names. Never snapshot full sensitive rows.
create or replace function public.audit_sensitive_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_church_id uuid;
  target_id uuid;
  action_label text;
  changed_columns text[] := '{}';
begin
  target_church_id := new.church_id;
  target_id := new.id;
  action_label := lower(tg_op);

  if tg_op = 'UPDATE' then
    select coalesce(array_agg(n.key order by n.key), '{}')
      into changed_columns
      from jsonb_each(to_jsonb(new)) as n
      join jsonb_each(to_jsonb(old)) as o using (key)
      where n.value is distinct from o.value
        and n.key not in ('updated_at', 'updated_by');
  end if;

  insert into public.audit_logs (church_id, actor_user_id, action, entity_type, entity_id, summary, metadata)
  values (
    target_church_id,
    auth.uid(),
    action_label,
    tg_table_name,
    target_id,
    initcap(action_label) || ' ' || replace(tg_table_name, '_', ' '),
    jsonb_build_object('changed_columns', changed_columns)
  );
  return new;
end;
$$;

create trigger members_audit after insert or update on public.members for each row execute function public.audit_sensitive_change();
create trigger pastoral_notes_audit after insert or update on public.pastoral_notes for each row execute function public.audit_sensitive_change();
create trigger finance_audit after insert or update on public.financial_transactions for each row execute function public.audit_sensitive_change();

alter table public.churches enable row level security;
alter table public.profiles enable row level security;
alter table public.user_church_roles enable row level security;
alter table public.households enable row level security;
alter table public.members enable row level security;
alter table public.pastoral_notes enable row level security;
alter table public.ministries enable row level security;
alter table public.ministry_memberships enable row level security;
alter table public.services enable row level security;
alter table public.service_user_assignments enable row level security;
alter table public.attendance_sessions enable row level security;
alter table public.attendance_records enable row level security;
alter table public.programme_items enable row level security;
alter table public.financial_categories enable row level security;
alter table public.financial_transactions enable row level security;
alter table public.sermons enable row level security;
alter table public.visitors enable row level security;
alter table public.announcements enable row level security;
alter table public.event_registrations enable row level security;
alter table public.volunteer_assignments enable row level security;
alter table public.sermon_media enable row level security;
alter table public.audit_logs enable row level security;

create policy churches_read_member on public.churches for select to authenticated using (public.has_church_access(id));
create policy churches_update_admin on public.churches for update to authenticated using (public.has_church_role(id, array['super_admin'])) with check (public.has_church_role(id, array['super_admin']));

create policy profiles_read_self on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_update_self on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy church_roles_read_self_or_admin on public.user_church_roles for select to authenticated using (user_id = auth.uid() or public.has_church_role(church_id, array['super_admin']));
create policy church_roles_manage_admin on public.user_church_roles for all to authenticated using (public.has_church_role(church_id, array['super_admin'])) with check (public.has_church_role(church_id, array['super_admin']));

create policy households_read on public.households for select to authenticated using (public.has_church_role(church_id, array['super_admin','pastor','admin']));
create policy households_add on public.households for insert to authenticated with check (public.has_church_role(church_id, array['super_admin','admin']));
create policy households_update on public.households for update to authenticated using (public.has_church_role(church_id, array['super_admin','admin','pastor'])) with check (public.has_church_role(church_id, array['super_admin','admin','pastor']));

create policy members_read on public.members for select to authenticated using (public.has_church_role(church_id, array['super_admin','pastor','admin']));
create policy members_add on public.members for insert to authenticated with check (public.has_church_role(church_id, array['super_admin','admin']));
create policy members_update on public.members for update to authenticated using (public.has_church_role(church_id, array['super_admin','admin'])) with check (public.has_church_role(church_id, array['super_admin','admin']));
create policy pastoral_notes_read on public.pastoral_notes for select to authenticated using (public.has_church_role(church_id, array['super_admin','pastor']));
create policy pastoral_notes_add on public.pastoral_notes for insert to authenticated with check (public.has_church_role(church_id, array['super_admin','pastor']));
create policy pastoral_notes_update on public.pastoral_notes for update to authenticated using (public.has_church_role(church_id, array['super_admin','pastor'])) with check (public.has_church_role(church_id, array['super_admin','pastor']));

create policy ministries_read on public.ministries for select to authenticated using (public.has_church_access(church_id));
create policy ministries_manage on public.ministries for all to authenticated using (public.has_church_role(church_id, array['super_admin','admin','pastor'])) with check (public.has_church_role(church_id, array['super_admin','admin','pastor']));
create policy ministry_memberships_read_admin on public.ministry_memberships for select to authenticated using (public.has_church_role(church_id, array['super_admin','admin','pastor']));
create policy ministry_memberships_manage on public.ministry_memberships for all to authenticated using (public.has_church_role(church_id, array['super_admin','admin','pastor'])) with check (public.has_church_role(church_id, array['super_admin','admin','pastor']));

create policy services_read on public.services for select to authenticated using (public.has_church_access(church_id));
create policy services_manage on public.services for all to authenticated using (public.has_church_role(church_id, array['super_admin','admin','pastor'])) with check (public.has_church_role(church_id, array['super_admin','admin','pastor']));
create policy service_user_assignments_read on public.service_user_assignments for select to authenticated using (user_id = auth.uid() or public.has_church_role(church_id, array['super_admin','admin']));
create policy service_user_assignments_manage on public.service_user_assignments for all to authenticated using (public.has_church_role(church_id, array['super_admin','admin'])) with check (public.has_church_role(church_id, array['super_admin','admin']));

create policy attendance_sessions_read on public.attendance_sessions for select to authenticated using (public.has_church_access(church_id));
create policy attendance_sessions_add on public.attendance_sessions for insert to authenticated with check (public.can_capture_attendance(church_id, service_id));
create policy attendance_sessions_update on public.attendance_sessions for update to authenticated using (public.can_capture_attendance(church_id, service_id)) with check (public.can_capture_attendance(church_id, service_id));
create policy attendance_records_read on public.attendance_records for select to authenticated using (public.has_church_role(church_id, array['super_admin','admin','pastor']) or public.can_capture_attendance(church_id, (select s.service_id from public.attendance_sessions as s where s.id = session_id and s.church_id = attendance_records.church_id)));
create policy attendance_records_add on public.attendance_records for insert to authenticated with check (public.can_capture_attendance(church_id, (select s.service_id from public.attendance_sessions as s where s.id = session_id and s.church_id = attendance_records.church_id)));
create policy attendance_records_remove on public.attendance_records for delete to authenticated using (public.can_capture_attendance(church_id, (select s.service_id from public.attendance_sessions as s where s.id = session_id and s.church_id = attendance_records.church_id)));

create policy programme_read on public.programme_items for select to authenticated using (public.has_church_access(church_id));
create policy programme_add on public.programme_items for insert to authenticated with check (public.can_manage_ministry(church_id, ministry_id));
create policy programme_update on public.programme_items for update to authenticated using (public.can_manage_ministry(church_id, ministry_id)) with check (public.can_manage_ministry(church_id, ministry_id));

create policy finance_categories_read on public.financial_categories for select to authenticated using (public.has_church_role(church_id, array['super_admin','treasurer']));
create policy finance_categories_manage on public.financial_categories for all to authenticated using (public.has_church_role(church_id, array['super_admin','treasurer'])) with check (public.has_church_role(church_id, array['super_admin','treasurer']));
create policy finance_transactions_read on public.financial_transactions for select to authenticated using (public.has_church_role(church_id, array['super_admin','treasurer']));
create policy finance_transactions_add on public.financial_transactions for insert to authenticated with check (public.has_church_role(church_id, array['super_admin','treasurer']));
create policy finance_transactions_update on public.financial_transactions for update to authenticated using (public.has_church_role(church_id, array['super_admin','treasurer'])) with check (public.has_church_role(church_id, array['super_admin','treasurer']));

create policy sermons_read on public.sermons for select to authenticated using (public.has_church_access(church_id));
create policy sermons_add on public.sermons for insert to authenticated with check (public.has_church_role(church_id, array['super_admin','pastor','admin']));
create policy sermons_update on public.sermons for update to authenticated using (public.has_church_role(church_id, array['super_admin','pastor','admin'])) with check (public.has_church_role(church_id, array['super_admin','pastor','admin']));

create policy visitors_read on public.visitors for select to authenticated using (public.has_church_role(church_id, array['super_admin','pastor','admin']));
create policy visitors_add on public.visitors for insert to authenticated with check (public.has_church_role(church_id, array['super_admin','pastor','admin']));
create policy visitors_update on public.visitors for update to authenticated using (public.has_church_role(church_id, array['super_admin','pastor','admin'])) with check (public.has_church_role(church_id, array['super_admin','pastor','admin']));

create policy announcements_read on public.announcements for select to authenticated using (
  public.has_church_role(church_id, array['super_admin','pastor','admin'])
  or (status = 'published' and (visible_until is null or visible_until >= current_date) and public.has_church_access(church_id))
);
create policy announcements_add on public.announcements for insert to authenticated with check (public.has_church_role(church_id, array['super_admin','pastor','admin']));
create policy announcements_update on public.announcements for update to authenticated using (public.has_church_role(church_id, array['super_admin','pastor','admin'])) with check (public.has_church_role(church_id, array['super_admin','pastor','admin']));

create policy event_registrations_read on public.event_registrations for select to authenticated using (public.has_church_role(church_id, array['super_admin','admin','pastor']));
create policy event_registrations_manage on public.event_registrations for all to authenticated using (public.has_church_role(church_id, array['super_admin','admin','pastor'])) with check (public.has_church_role(church_id, array['super_admin','admin','pastor']));
create policy volunteer_assignments_read on public.volunteer_assignments for select to authenticated using (public.has_church_role(church_id, array['super_admin','admin','pastor']));
create policy volunteer_assignments_manage on public.volunteer_assignments for all to authenticated using (public.has_church_role(church_id, array['super_admin','admin','pastor'])) with check (public.has_church_role(church_id, array['super_admin','admin','pastor']));
create policy sermon_media_read on public.sermon_media for select to authenticated using (public.has_church_access(church_id));
create policy sermon_media_manage on public.sermon_media for all to authenticated using (public.has_church_role(church_id, array['super_admin','pastor','admin'])) with check (public.has_church_role(church_id, array['super_admin','pastor','admin']));

create policy audit_logs_read on public.audit_logs for select to authenticated using (
  public.has_church_role(church_id, array['super_admin'])
  or (entity_type = 'financial_transactions' and public.has_church_role(church_id, array['treasurer']))
  or (entity_type = 'members' and public.has_church_role(church_id, array['admin','pastor']))
  or (entity_type = 'pastoral_notes' and public.has_church_role(church_id, array['pastor']))
);
revoke insert, update, delete on public.audit_logs from anon, authenticated;

-- Supabase exposes tables through PostgREST only when grants exist; RLS remains the row-level gate.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on function public.has_church_role(uuid, text[]) to authenticated;
grant execute on function public.has_church_access(uuid) to authenticated;
grant execute on function public.can_capture_attendance(uuid, uuid) to authenticated;
grant execute on function public.can_manage_ministry(uuid, uuid) to authenticated;
grant execute on function public.attendance_member_lookup(uuid, uuid) to authenticated;
grant execute on function public.finance_member_lookup(uuid) to authenticated;
grant execute on function public.finance_summary(uuid) to authenticated;

commit;
