-- سامانه کیمیا سرام — ساختار دیتابیس Supabase
-- اجرا: Supabase Dashboard → SQL Editor → New query → این فایل را Paste و Run کنید (فقط یک بار).

-- ───────── پروفایل کاربران ─────────
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  name text not null,
  role text not null default 'sales',
  title text not null default '',
  unit text not null default '',
  personnel text not null,
  active boolean not null default false,
  created_at timestamptz not null default now()
);
create sequence if not exists public.personnel_seq start 2001;

-- ───────── داده‌های مشترک ─────────
create table if not exists public.cases (
  id text primary key,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create table if not exists public.notices (
  id text primary key,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_by uuid
);
create table if not exists public.app_settings (
  key text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid
);

-- ───────── توابع کمکی ─────────
create or replace function public.is_active() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.profiles where id = auth.uid() and active) $$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.profiles where id = auth.uid() and active and role = 'admin') $$;

-- با ثبت‌نام: پروفایل ساخته می‌شود. اولین کاربر = مدیر سیستم (فعال). بقیه تا تأیید مدیر غیرفعال‌اند.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  req text := coalesce(new.raw_user_meta_data->>'role', 'sales');
  first_user boolean;
  r text; t text; u text;
begin
  select not exists (select 1 from public.profiles) into first_user;
  if first_user then
    r := 'admin'; t := 'مدیر سیستم'; u := 'فناوری';
  else
    case req
      when 'salesManager' then r := req; t := 'مدیر فروش';          u := 'فروش';
      when 'accountant'   then r := req; t := 'حسابدار';             u := 'حسابداری';
      when 'finance'      then r := req; t := 'مدیر مالی';           u := 'مالی';
      when 'ceo'          then r := req; t := 'مدیرعامل';            u := 'مدیریت';
      when 'weighbridge'  then r := req; t := 'مسئول باسکول و خروج'; u := 'لجستیک';
      when 'archive'      then r := req; t := 'مسئول بایگانی فروش';  u := 'فروش';
      else                     r := 'sales'; t := 'کارشناس فروش';    u := 'فروش';
    end case;
  end if;
  insert into public.profiles (id, username, name, role, title, unit, personnel, active)
  values (new.id,
          lower(coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1))),
          coalesce(nullif(new.raw_user_meta_data->>'name', ''), 'کاربر'),
          r, t, u, nextval('public.personnel_seq')::text, first_user);
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- ───────── دسترسی (RLS) ─────────
alter table public.profiles     enable row level security;
alter table public.cases        enable row level security;
alter table public.notices      enable row level security;
alter table public.app_settings enable row level security;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_active());
drop policy if exists profiles_admin_update on public.profiles;
create policy profiles_admin_update on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists cases_all on public.cases;
create policy cases_all on public.cases for all to authenticated
  using (public.is_active()) with check (public.is_active());
drop policy if exists notices_all on public.notices;
create policy notices_all on public.notices for all to authenticated
  using (public.is_active()) with check (public.is_active());
drop policy if exists settings_all on public.app_settings;
create policy settings_all on public.app_settings for all to authenticated
  using (public.is_active()) with check (public.is_active());

-- ───────── فایل‌های حواله (خصوصی) ─────────
insert into storage.buckets (id, name, public) values ('case-files', 'case-files', false)
on conflict (id) do nothing;

drop policy if exists case_files_select on storage.objects;
create policy case_files_select on storage.objects for select to authenticated
  using (bucket_id = 'case-files' and public.is_active());
drop policy if exists case_files_insert on storage.objects;
create policy case_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'case-files' and public.is_active());

-- ───────── لحظه‌ای (Realtime) ─────────
do $$ begin
  alter publication supabase_realtime add table public.cases;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.notices;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.app_settings;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.profiles;
exception when duplicate_object then null; end $$;
